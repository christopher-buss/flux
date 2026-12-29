import { awaitDefer } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionMap } from "../../actions/action-types";
import { searchInputContexts } from "./find-instances";
import type { InputInstanceData, InstanceSearch } from "./input-instances";

const TEST_ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

interface Found extends InputInstanceData {
	readonly connections: InstanceSearch;
}

function createChild<Kind extends "Folder" | "InputAction" | "InputContext">(
	kind: Kind,
	name: string,
	parent?: Instance,
): CreatableInstances[Kind] {
	const child = new Instance(kind);
	child.Name = name;
	child.Parent = parent;
	return child;
}

function createServerContext(name: string, folder?: Instance): InputContext {
	const inputContext = createChild("InputContext", name);
	createChild("InputAction", "jump", inputContext);
	inputContext.Parent = folder;
	return inputContext;
}

function find(parent: Instance, ...contextNames: ReadonlyArray<string>): Found {
	const connections: InstanceSearch = [];
	const data = {
		actionsByContext: new Map<string, Map<string, InputAction>>(),
		connections,
		enabledByContext: new Map<string, boolean>(),
		inputContexts: new Map<string, InputContext>(),
		instances: [],
		made: new Set<Instance>(),
		owned: false,
		parent,
		searches: new Set([connections]),
	} satisfies Found;
	searchInputContexts(data, { actions: TEST_ACTIONS, contextNames, search: connections });
	return data;
}

describe("searchInputContexts", () => {
	it("should find existing InputContext instances", () => {
		expect.assertions(2);

		const parent = new Instance("Folder");
		const gameplay = createServerContext("gameplay", createChild("Folder", "input", parent));
		const found = find(parent, "gameplay");

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
		expect(found.instances).toBeEmpty();
	});

	it("should collect InputAction instances from found contexts", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const gameplay = createServerContext("gameplay", createChild("Folder", "input", parent));
		createChild("Folder", "notAnAction", gameplay);
		const found = find(parent, "gameplay");

		expect(found.actionsByContext.get("gameplay")).toStrictEqual(
			new Map([["jump", gameplay.FindFirstChild("jump")]]),
		);
	});

	it("should discover an InputAction for every declaring context", () => {
		expect.assertions(2);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		const gameplay = createServerContext("gameplay", folder);
		const ui = createServerContext("ui", folder);
		const { actionsByContext } = find(parent, "gameplay", "ui");

		expect(actionsByContext.get("gameplay")!.get("jump")!.Parent).toBe(gameplay);
		expect(actionsByContext.get("ui")!.get("jump")!.Parent).toBe(ui);
	});

	it("should find an action that arrives after its context", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const gameplay = createServerContext("gameplay", createChild("Folder", "input", parent));
		const found = find(parent, "gameplay");
		const move = createChild("InputAction", "move", gameplay);
		awaitDefer();

		expect(found.actionsByContext.get("gameplay")!.get("move")).toBe(move);
	});

	it("should set up ChildAdded for missing contexts", () => {
		expect.assertions(1);

		expect(find(new Instance("Folder"), "gameplay").connections.size()).toBe(1);
	});

	it("should find context added after subscribe via ChildAdded", () => {
		expect.assertions(3);

		const parent = new Instance("Folder");
		const found = find(parent, "gameplay");
		const folder = createChild("Folder", "input", parent);
		awaitDefer();

		expect(found.connections.size()).toBe(2);

		const gameplay = createServerContext("gameplay", folder);
		awaitDefer();

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
		expect(found.actionsByContext.get("gameplay")!.has("jump")).toBeTrue();
	});

	it("should ignore a child of the parent that is not the input folder", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const found = find(parent, "gameplay");
		createServerContext("gameplay", createChild("Folder", "other", parent));
		createServerContext("gameplay", createChild("InputContext", "input", parent));
		awaitDefer();

		expect(found.inputContexts.size()).toBe(0);
	});

	it("should ignore non-InputContext children via ChildAdded", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		const found = find(parent, "gameplay");
		createChild("Folder", "gameplay", folder);
		awaitDefer();

		expect(found.inputContexts.has("gameplay")).toBeFalse();
	});

	it("should ignore wrong-named InputContext via ChildAdded", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		const found = find(parent, "gameplay");
		createChild("InputContext", "other", folder);
		awaitDefer();

		expect(found.inputContexts.size()).toBe(0);
	});

	it("should ignore a context that left the folder before the search saw it", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		const found = find(parent, "gameplay");
		createServerContext("gameplay", folder).Destroy();
		awaitDefer();

		expect(found.inputContexts.has("gameplay")).toBeFalse();
	});

	it("should keep the first context that it finds in a folder", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		const gameplay = createServerContext("gameplay", folder);
		const found = find(parent, "gameplay");
		createServerContext("gameplay", folder);
		awaitDefer();

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
	});

	it("should wait for the context when a child of another class has its name", () => {
		expect.assertions(2);

		const parent = new Instance("Folder");
		const folder = createChild("Folder", "input", parent);
		createChild("Folder", "gameplay", folder);
		const found = find(parent, "gameplay");

		expect(found.inputContexts.has("gameplay")).toBeFalse();

		const gameplay = createServerContext("gameplay", folder);
		awaitDefer();

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
	});
});
