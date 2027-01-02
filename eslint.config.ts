import { GLOB_SRC, isentinel } from "@isentinel/eslint-config";

const PACKAGE_SOURCE = [`packages/*/{src,test}/${GLOB_SRC}`];

export default isentinel(
	{
		name: "flux",
		antiSlop: true,
		ignores: ["**/out-test/**/*", "**/out-tsc/**/*", "types/roblox/**/*"],
		jsdoc: false,
		keepInEslint: ["ts/only-throw-error"],
		namedConfigs: true,
		naming: {
			selectors: [
				{
					format: ["strictCamelCase", "StrictPascalCase"],
					leadingUnderscore: "allowSingleOrDouble",
					selector: ["classProperty", "typeProperty", "variable"],
					types: ["Entity", "Pair", "Tag"].map((name) => ({ name, from: "@rbxts/jecs" })),
				},
				{
					format: ["strictCamelCase", "StrictPascalCase"],
					selector: "classProperty",
					types: ["Element", "ReactNode"].map((name) => {
						return { returns: { name, from: "@rbxts/react" } };
					}),
				},
			],
		},
		oxlint: "native",
		pnpm: false,
		roblox: {
			files: PACKAGE_SOURCE,
			filesTypeAware: PACKAGE_SOURCE,
		},
		rules: {
			"small-rules/starts-with-verb": "off",
		},
		spellCheck: false,
		test: {
			jest: {
				extended: true,
				helpers: [`packages/*/test/${GLOB_SRC}`, `packages/test-utils/src/${GLOB_SRC}`],
			},
			vitest: false,
		},
		type: "package",
		typescript: {
			parserOptionsTypeAware: {
				projectService: true,
			},
		},
	},
	{
		name: "project/workspace-file",
		files: ["pnpm-workspace.yaml"],
		rules: {
			"yaml/sort-keys": "off",
		},
	},
);
