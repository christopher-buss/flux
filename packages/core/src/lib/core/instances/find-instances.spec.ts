import { describe, expect, it } from "@rbxts/jest-globals";

import { createFakeInstance, type FakeInstance } from "#test/helpers/unit/fake-instance";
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

function createParent() {
	const parent = createFakeInstance("Folder", "parent");
	return { addFolder: () => parent.addChild(createFakeInstance("Folder", "input")), parent };
}

function addServerContext(name: string, folder: FakeInstance<"Folder">) {
	const inputContext = createFakeInstance("InputContext", name);
	inputContext.addChild(createFakeInstance("InputAction", "jump"));
	return folder.addChild(inputContext);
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

		const { addFolder, parent } = createParent();
		const gameplay = addServerContext("gameplay", addFolder());
		const found = find(parent, "gameplay");

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
		expect(found.instances).toBeEmpty();
	});

	it("should collect InputAction instances from found contexts", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const gameplay = addServerContext("gameplay", addFolder());
		gameplay.addChild(createFakeInstance("Folder", "notAnAction"));
		const found = find(parent, "gameplay");

		expect(found.actionsByContext.get("gameplay")).toStrictEqual(
			new Map([["jump", gameplay.FindFirstChild("jump")]]),
		);
	});

	it("should discover an InputAction for every declaring context", () => {
		expect.assertions(2);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		const gameplay = addServerContext("gameplay", folder);
		const ui = addServerContext("ui", folder);
		const { actionsByContext } = find(parent, "gameplay", "ui");

		expect(actionsByContext.get("gameplay")!.get("jump")!.Parent).toBe(gameplay);
		expect(actionsByContext.get("ui")!.get("jump")!.Parent).toBe(ui);
	});

	it("should find an action that arrives after its context", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const gameplay = addServerContext("gameplay", addFolder());
		const found = find(parent, "gameplay");
		const move = gameplay.addChild(createFakeInstance("InputAction", "move"));

		expect(found.actionsByContext.get("gameplay")!.get("move")).toBe(move);
	});

	it("should set up ChildAdded for missing contexts", () => {
		expect.assertions(1);

		expect(find(createParent().parent, "gameplay").connections.size()).toBe(1);
	});

	it("should find context added after subscribe via ChildAdded", () => {
		expect.assertions(3);

		const { addFolder, parent } = createParent();
		const found = find(parent, "gameplay");
		const folder = addFolder();

		expect(found.connections.size()).toBe(2);

		const gameplay = addServerContext("gameplay", folder);

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
		expect(found.actionsByContext.get("gameplay")!.has("jump")).toBeTrue();
	});

	it("should ignore a child of the parent that is not the input folder", () => {
		expect.assertions(1);

		const { parent } = createParent();
		const found = find(parent, "gameplay");
		for (const decoy of [
			createFakeInstance("Folder", "other"),
			createFakeInstance("InputContext", "input"),
		]) {
			decoy.addChild(createFakeInstance("InputContext", "gameplay"));
			parent.addChild(decoy);
		}

		expect(found.inputContexts.size()).toBe(0);
	});

	it("should ignore non-InputContext children via ChildAdded", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		const found = find(parent, "gameplay");
		folder.addChild(createFakeInstance("Folder", "gameplay"));

		expect(found.inputContexts.has("gameplay")).toBeFalse();
	});

	it("should ignore wrong-named InputContext via ChildAdded", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		const found = find(parent, "gameplay");
		folder.addChild(createFakeInstance("InputContext", "other"));

		expect(found.inputContexts.size()).toBe(0);
	});

	it("should ignore a context that left the folder before the search saw it", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		folder.ChildAdded.Connect((child) => {
			child.Destroy();
		});
		const found = find(parent, "gameplay");
		addServerContext("gameplay", folder);

		expect(found.inputContexts.has("gameplay")).toBeFalse();
	});

	it("should keep the first context that it finds in a folder", () => {
		expect.assertions(1);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		const gameplay = addServerContext("gameplay", folder);
		const found = find(parent, "gameplay");
		addServerContext("gameplay", folder);

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
	});

	it("should wait for the context when a child of another class has its name", () => {
		expect.assertions(2);

		const { addFolder, parent } = createParent();
		const folder = addFolder();
		folder.addChild(createFakeInstance("Folder", "gameplay"));
		const found = find(parent, "gameplay");

		expect(found.inputContexts.has("gameplay")).toBeFalse();

		const gameplay = addServerContext("gameplay", folder);

		expect(found.inputContexts.get("gameplay")).toBe(gameplay);
	});
});
