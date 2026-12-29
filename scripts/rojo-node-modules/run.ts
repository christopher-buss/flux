import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PUBLIC_SCOPE = "@rbxts";
const SCOPES = [PUBLIC_SCOPE, "@rbxts-js"];
const RUNTIME_DEPENDENCY_FIELDS = ["dependencies", "peerDependencies"];
const GLOB_IGNORE_PATHS = ["**/.package-lock.json", "**/package.json", "**/tsconfig.json"];
const VERSION_PART_SEPARATOR = /[-+.]/;
const NAME_COLLATOR = new Intl.Collator();
const ROJO_PROJECT_FILE = "default.project.json";
const LUAU_ENTRY = /\.luau?$/;

interface PackageEntry {
	dependencies?: Record<string, string>;
	url: string;
}

interface PackageMap {
	packages: Record<string, PackageEntry>;
}

interface PackageMount {
	readonly folders: ReadonlyArray<string>;
	readonly packageDirectory: string;
}

interface ProjectNode {
	$className?: string;
	$path?: string;
	[child: string]: ProjectNode | string | undefined;
}

type FileSystem = Pick<typeof fs, "existsSync" | "readFileSync" | "realpathSync" | "writeFileSync">;
type PackageMounts = ReadonlyMap<string, PackageMount>;
type Logger = Pick<Console, "log" | "warn">;

interface GenerateOptions {
	readonly fileSystem?: FileSystem;
	readonly logger?: Logger;
}

interface Install {
	readonly fileSystem: FileSystem;
	readonly map: PackageMap;
	readonly nodeModules: string;
}

interface ResolutionState {
	fileSystem: FileSystem;
	locations: Map<string, string>;
	queue: Array<string>;
}

export function generateRojoNodeModules(
	projectRoot: string,
	{ fileSystem = fs, logger = console }: GenerateOptions = {},
): void {
	const nodeModules = fileSystem.realpathSync.native(path.join(projectRoot, "node_modules"));
	const packageMapPath = path.join(nodeModules, ".package-map.json");
	assert.ok(
		fileSystem.existsSync(packageMapPath),
		`${packageMapPath} not found. pnpm generates it during install; run "pnpm install" to recreate it.`,
	);

	const map = readPackageMap(fileSystem, packageMapPath);
	const winners = resolveWinners(map, logger);
	assert.ok(winners.size > 0, `no scoped packages (${SCOPES.join(", ")}) found in package-map`);

	const install = { fileSystem, map, nodeModules };
	const externalMounts = locateWinners(winners, resolvePackageLocations(install));
	const outputs = new Map([
		[nodeModules, buildScopeTrees(fileSystem, { base: nodeModules, mounts: externalMounts })],
		...buildConsumerScopeTrees(install, externalMounts),
	]);

	for (const [directory, scopeTrees] of outputs) {
		writeScopeProjects(fileSystem, { directory, logger, projectRoot, scopeTrees });
	}
}

function writeScopeProjects(
	fileSystem: FileSystem,
	{
		directory,
		logger,
		projectRoot,
		scopeTrees,
	}: {
		readonly directory: string;
		readonly logger: Logger;
		readonly projectRoot: string;
		readonly scopeTrees: Map<string, ProjectNode>;
	},
): void {
	for (const [scope, tree] of scopeTrees) {
		const output = path.join(directory, `${scope}.project.json`);
		const project = { name: scope, globIgnorePaths: GLOB_IGNORE_PATHS, tree };
		fileSystem.writeFileSync(output, `${JSON.stringify(project, undefined, "\t")}\n`);
		logger.log(
			`Wrote ${path.relative(projectRoot, output)} (${Object.keys(tree).length - 1} packages)`,
		);
	}
}

function isRecord(value: JSONValue | undefined): value is JSONObject {
	return typeof value === "object" && value !== null;
}

function malformedPackageMap(packageMapPath: string): Error {
	return new Error(
		`${packageMapPath} is malformed. pnpm generates it during install; run "pnpm install" to recreate it.`,
	);
}

function hasStringValues(value: JSONObject): value is Record<string, string> {
	return Object.values(value).every((entry) => typeof entry === "string");
}

function readDependencies(
	{ dependencies }: JSONObject,
	packageMapPath: string,
): Record<string, string> | undefined {
	if (dependencies === undefined) {
		return undefined;
	}

	if (!isRecord(dependencies) || !hasStringValues(dependencies)) {
		throw malformedPackageMap(packageMapPath);
	}

	return { ...dependencies };
}

function readPackageEntry(value: JSONValue, packageMapPath: string): PackageEntry {
	if (!isRecord(value) || typeof value["url"] !== "string") {
		throw malformedPackageMap(packageMapPath);
	}

	const dependencies = readDependencies(value, packageMapPath);

	return dependencies === undefined ? { url: value["url"] } : { dependencies, url: value["url"] };
}

function readPackageMap(fileSystem: FileSystem, packageMapPath: string): PackageMap {
	const parsed = JSON.parse(fileSystem.readFileSync(packageMapPath, "utf8"));
	const parsedPackages = isRecord(parsed) ? parsed["packages"] : undefined;
	if (!isRecord(parsedPackages) || !isRecord(parsedPackages["."])) {
		throw new Error(
			`${packageMapPath} is malformed. pnpm generates it during install; run "pnpm install" to recreate it.`,
		);
	}

	const packages: Record<string, PackageEntry> = {};
	for (const [key, value] of Object.entries(parsedPackages)) {
		packages[key] = readPackageEntry(value, packageMapPath);
	}

	return { packages };
}

function withoutPeerSuffix(key: string): string {
	const peerStart = key.indexOf("(");
	return peerStart === -1 ? key : key.slice(0, peerStart);
}

function parseKey(key: string) {
	const withoutSuffix = withoutPeerSuffix(key);
	const at = withoutSuffix.lastIndexOf("@");
	assert.ok(at > 0, `Unparsable package-map key: ${key}`);
	return { name: withoutSuffix.slice(0, at), version: withoutSuffix.slice(at + 1) };
}

function compareVersions(left: string, right: string): number {
	const leftParts = left.split(VERSION_PART_SEPARATOR);
	const rightParts = right.split(VERSION_PART_SEPARATOR);
	for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
		const leftPart = leftParts[index] ?? "";
		const rightPart = rightParts[index] ?? "";
		const leftNumber = Number(leftPart);
		const rightNumber = Number(rightPart);
		if (!Number.isNaN(leftNumber) && !Number.isNaN(rightNumber)) {
			if (leftNumber !== rightNumber) {
				return leftNumber - rightNumber;
			}
		} else {
			const compared = leftPart.localeCompare(rightPart);
			if (compared !== 0) {
				return compared;
			}
		}
	}

	return 0;
}

function isScoped(name: string): boolean {
	return SCOPES.some((scope) => name.startsWith(`${scope}/`));
}

function directWinners(map: PackageMap): Map<string, string> {
	const winners = new Map<string, string>();
	const rootDependencies = map.packages["."]?.dependencies ?? {};
	for (const [name, fullKey] of Object.entries(rootDependencies)) {
		if (isScoped(name)) {
			winners.set(name, fullKey);
		}
	}

	return winners;
}

function isExternalPackageKey(key: string): boolean {
	return key !== "." && withoutPeerSuffix(key).lastIndexOf("@") > 0;
}

function transitiveCandidates(
	map: PackageMap,
	winners: Map<string, string>,
): Map<string, Array<string>> {
	const candidates = new Map<string, Array<string>>();
	for (const key of Object.keys(map.packages)) {
		if (!isExternalPackageKey(key)) {
			continue;
		}

		const { name } = parseKey(key);
		if (!isScoped(name) || winners.has(name)) {
			continue;
		}

		const existing = candidates.getOrInsert(name, []);
		existing.push(key);
	}

	return candidates;
}

function resolveWinners(map: PackageMap, logger: Logger): Map<string, string> {
	const winners = directWinners(map);
	for (const [name, keys] of transitiveCandidates(map, winners)) {
		const winner = keys.reduce((best, key) => {
			return compareVersions(parseKey(key).version, parseKey(best).version) > 0 ? key : best;
		});
		if (keys.length > 1) {
			const versions = keys.map((key) => parseKey(key).version).join(", ");
			logger.warn(
				`Transitive version collision for ${name}: [${versions}] -> chose ${parseKey(winner).version}`,
			);
		}

		winners.set(name, winner);
	}

	return winners;
}

function containingNodeModules(packageDirectory: string, packageName: string): string {
	return packageName.startsWith("@")
		? path.dirname(path.dirname(packageDirectory))
		: path.dirname(packageDirectory);
}

function seedPackageLocations({ fileSystem, map, nodeModules }: Install): ResolutionState {
	const locations = new Map<string, string>();
	const queue = new Array<string>();
	for (const [key, entry] of Object.entries(map.packages)) {
		const fromUrl = path.resolve(nodeModules, entry.url);
		if (!fileSystem.existsSync(fromUrl)) {
			continue;
		}

		locations.set(key, fileSystem.realpathSync.native(fromUrl));
		queue.push(key);
	}

	return { fileSystem, locations, queue };
}

function resolveDependencyLocation(
	dependencyRoot: string,
	name: string,
	dependencyKey: string,
	{ fileSystem, locations, queue }: ResolutionState,
): void {
	if (locations.has(dependencyKey)) {
		return;
	}

	const installedPath = path.join(dependencyRoot, name);
	if (fileSystem.existsSync(installedPath)) {
		locations.set(dependencyKey, fileSystem.realpathSync.native(installedPath));
		queue.push(dependencyKey);
	}
}

function resolvePackageLocations(install: Install): Map<string, string> {
	const { map } = install;
	const state = seedPackageLocations(install);
	const { locations, queue } = state;
	for (const key of queue) {
		const packageDirectory = locations.get(key);
		assert.ok(packageDirectory !== undefined);
		const entry = map.packages[key];
		assert.ok(entry !== undefined, `package-map has no entry for dependency key: ${key}`);
		const dependencyRoot = isExternalPackageKey(key)
			? containingNodeModules(packageDirectory, parseKey(key).name)
			: path.join(packageDirectory, "node_modules");

		const dependencies = entry.dependencies ?? {};
		for (const [name, dependencyKey] of Object.entries(dependencies)) {
			if (dependencyKey !== key) {
				resolveDependencyLocation(dependencyRoot, name, dependencyKey, state);
			}
		}
	}

	return locations;
}

function packageInstanceName(
	fileSystem: FileSystem,
	{ fallback, projectFile }: { readonly fallback: string; readonly projectFile: string },
): string {
	if (!fileSystem.existsSync(projectFile)) {
		return fallback;
	}

	const parsed = JSON.parse(fileSystem.readFileSync(projectFile, "utf8"));
	const name = isRecord(parsed) ? parsed["name"] : undefined;
	if (typeof name === "string" && name.length > 0) {
		return name;
	}

	return fallback;
}

function mountNode(base: string, { folders, packageDirectory }: PackageMount): ProjectNode {
	const directory = path.join(packageDirectory, ...folders);
	return folders.reduceRight<ProjectNode>(
		(child, folder) => ({ $className: "Folder", [folder]: child }),
		{ $path: path.relative(base, directory).split(path.sep).join("/") },
	);
}

function buildScopeTrees(
	fileSystem: FileSystem,
	{ base, mounts }: { readonly base: string; readonly mounts: PackageMounts },
): Map<string, ProjectNode> {
	const scopeNodes = new Map<string, ProjectNode>();
	const sortedMounts = [...mounts].toSorted(([left], [right]) => {
		return NAME_COLLATOR.compare(left, right);
	});

	for (const [name, mount] of sortedMounts) {
		const slash = name.indexOf("/");
		const scope = name.slice(0, slash);
		const node = scopeNodes.getOrInsertComputed(scope, () => ({ $className: "Folder" }));
		const instanceName = packageInstanceName(fileSystem, {
			fallback: name.slice(slash + 1),
			projectFile: path.join(mount.packageDirectory, ROJO_PROJECT_FILE),
		});
		assert.ok(
			node[instanceName] === undefined,
			`duplicate Rojo instance name in ${scope}: ${instanceName}`,
		);
		node[instanceName] = mountNode(base, mount);
	}

	return scopeNodes;
}

function locateWinners(
	winners: Map<string, string>,
	locations: Map<string, string>,
): PackageMounts {
	return new Map(
		winners.entries().map(([name, fullKey]) => {
			const packageDirectory = locations.get(fullKey);
			assert.ok(
				packageDirectory !== undefined,
				`package directory missing on disk: ${name} (${fullKey})`,
			);
			return [name, { folders: [], packageDirectory }];
		}),
	);
}

function isWorkspaceImporterKey(key: string): boolean {
	return key !== "." && !isExternalPackageKey(key);
}

function readManifest(fileSystem: FileSystem, packageDirectory: string): JSONObject {
	const manifest = JSON.parse(
		fileSystem.readFileSync(path.join(packageDirectory, "package.json"), "utf8"),
	);
	return isRecord(manifest) ? manifest : {};
}

function workspaceMount(
	fileSystem: FileSystem,
	{ manifest, packageDirectory }: { manifest: JSONObject; packageDirectory: string },
): PackageMount | undefined {
	if (fileSystem.existsSync(path.join(packageDirectory, ROJO_PROJECT_FILE))) {
		return { folders: [], packageDirectory };
	}

	const { main } = manifest;
	return typeof main === "string" && LUAU_ENTRY.test(main)
		? { folders: path.posix.normalize(main).split("/").slice(0, -1), packageDirectory }
		: undefined;
}

function runtimeDependencies(manifest: JSONObject, entry: PackageEntry): Array<[string, string]> {
	const names = new Set(
		RUNTIME_DEPENDENCY_FIELDS.flatMap((field) => {
			const dependencies = manifest[field];
			return isRecord(dependencies) ? Object.keys(dependencies) : [];
		}),
	);
	return Object.entries(entry.dependencies ?? {}).filter(([name]) => names.has(name));
}

function addWorkspaceMounts(
	mounts: Map<string, PackageMount>,
	{ dependencies, install }: { dependencies: ReadonlyArray<[string, string]>; install: Install },
): void {
	const { fileSystem, map, nodeModules } = install;
	for (const [name, key] of dependencies) {
		if (!name.startsWith("@") || !isWorkspaceImporterKey(key) || mounts.has(name)) {
			continue;
		}

		const entry = map.packages[key];
		assert.ok(entry !== undefined, `package-map has no entry for dependency key: ${key}`);
		const packageDirectory = path.resolve(nodeModules, entry.url);
		const manifest = readManifest(fileSystem, packageDirectory);
		const mount = workspaceMount(fileSystem, { manifest, packageDirectory });
		if (mount === undefined) {
			continue;
		}

		mounts.set(name, mount);
		addWorkspaceMounts(mounts, { dependencies: runtimeDependencies(manifest, entry), install });
	}
}

function isPublicName(name: string): boolean {
	return name.startsWith(`${PUBLIC_SCOPE}/`);
}

function consumerMounts(
	install: Install,
	{
		externalMounts,
		importer: [key, entry],
	}: { externalMounts: PackageMounts; importer: [string, PackageEntry] },
): PackageMounts {
	const dependencies = Object.entries(entry.dependencies ?? {}).filter(
		([, dependencyKey]) => dependencyKey !== key,
	);
	const workspaceMounts = new Map<string, PackageMount>();
	addWorkspaceMounts(workspaceMounts, { dependencies, install });
	const names = [...dependencies.map(([name]) => name), ...workspaceMounts.keys()];
	if (!names.some(isPublicName)) {
		return workspaceMounts;
	}

	const publicMounts = externalMounts.entries().filter(([name]) => isPublicName(name));
	return new Map([...publicMounts, ...workspaceMounts]);
}

function buildConsumerScopeTrees(
	install: Install,
	externalMounts: PackageMounts,
): Array<[string, Map<string, ProjectNode>]> {
	return Object.entries(install.map.packages)
		.filter(([key]) => isWorkspaceImporterKey(key))
		.map((importer) => {
			const [, { url }] = importer;
			const base = path.join(path.resolve(install.nodeModules, url), "node_modules");
			const mounts = consumerMounts(install, { externalMounts, importer });
			return [base, buildScopeTrees(install.fileSystem, { base, mounts })];
		});
}

const ENTRYPOINT = process.argv[1];
if (ENTRYPOINT !== undefined && import.meta.url === pathToFileURL(ENTRYPOINT).href) {
	generateRojoNodeModules(path.resolve(import.meta.dirname, "../.."));
}
