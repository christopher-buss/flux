import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { createFakeInstance } from "#test/helpers/unit/fake-instance";
import type { ActionMap } from "../../actions/action-types";
import type { ContextConfig } from "../../contexts/define";
import type { InputInstanceData, InstanceSearch } from "./input-instances";
import {
	addInputContext,
	adoptInputContext,
	createInputInstances,
	createInstanceData,
	destroyInputInstances,
	openSearch,
	setContextEnabled,
	stopSearch,
} from "./input-instances";

const TEST_ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

const TEST_CONTEXTS = {
	gameplay: {
		bindings: {
			jump: [Enum.KeyCode.Space],
			move: [Enum.KeyCode.W],
		},
		priority: 0,
	},
	ui: {
		bindings: {
			jump: [Enum.KeyCode.Return],
		},
		priority: 10,
		sink: true,
	},
} satisfies Record<string, ContextConfig>;

function createTestInstances(
	contextNames: ReadonlyArray<string>,
	parent = new Instance("Folder"),
): InputInstanceData {
	return createInputInstances({
		actions: TEST_ACTIONS,
		contextNames,
		contexts: TEST_CONTEXTS,
		made: new Set(),
		parent,
	});
}

function addUiContext(data: InputInstanceData): void {
	addInputContext(data, {
		actions: TEST_ACTIONS,
		config: TEST_CONTEXTS.ui,
		contextName: "ui",
		search: [],
	});
}

function createInputAction(name: string, parent: Instance): InputAction {
	const inputAction = new Instance("InputAction");
	inputAction.Name = name;
	inputAction.Parent = parent;
	return inputAction;
}

function createServerContext(parent: Instance): InputContext {
	const folder = new Instance("Folder");
	folder.Name = "input";
	folder.Parent = parent;
	const inputContext = new Instance("InputContext");
	inputContext.Name = "ui";
	inputContext.Parent = folder;
	return inputContext;
}

function adopt(data: InputInstanceData, inputContext: InputContext): InstanceSearch {
	const search: InstanceSearch = [];
	adoptInputContext(data, { actions: TEST_ACTIONS, contextName: "ui", inputContext, search });
	return search;
}

function getContextActions(
	data: InputInstanceData,
	contextName: string,
): ReadonlyMap<string, InputAction> {
	const actions = data.actionsByContext.get(contextName);
	assert(actions, `no instances for context: ${contextName}`);
	return actions;
}

describe("input-instances", () => {
	describe("createInputInstances", () => {
		it("should create InputContext instances for each context", () => {
			expect.assertions(2);

			const data = createTestInstances(["gameplay", "ui"]);

			expect(data.inputContexts.size()).toBe(2);
			expect(data.inputContexts.has("gameplay")).toBeTrue();
		});

		it("should create InputAction instances for bound actions", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			expect(getContextActions(data, "gameplay").has("jump")).toBeTrue();
		});

		it("should give each InputAction its type and bindings", () => {
			expect.assertions(4);

			const actions = getContextActions(createTestInstances(["gameplay"]), "gameplay");
			const move = actions.get("move")!;

			expect(actions.get("jump")!.Type).toBe(Enum.InputActionType.Bool);
			expect(move.Type).toBe(Enum.InputActionType.Direction2D);
			expect(move.Name).toBe("move");
			expect(move.FindFirstChildOfClass("InputBinding")!.KeyCode).toBe(Enum.KeyCode.W);
		});

		it("should ignore an 'input' child that is not a folder", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const decoy = new Instance("StringValue");
			decoy.Name = "input";
			decoy.Parent = parent;
			const data = createTestInstances(["ui"], parent);

			expect(data.inputContexts.get("ui")!.Parent).toStrictEqual(
				parent.FindFirstChildOfClass("Folder"),
			);
		});

		it("should not sink by default", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			expect(data.inputContexts.get("gameplay")!.Sink).toBeFalse();
		});

		it("should keep a separate InputAction per declaring context", () => {
			expect.assertions(3);

			const data = createTestInstances(["gameplay", "ui"]);

			const gameplayJump = getContextActions(data, "gameplay").get("jump");
			const uiJump = getContextActions(data, "ui").get("jump");

			expect(gameplayJump).toBeDefined();
			expect(uiJump).toBeDefined();
			expect(gameplayJump).never.toBe(uiJump);
		});

		it("should track all created instances for cleanup", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			expect(data.instances.size()).toBeGreaterThan(0);
		});

		it("should set priority and sink on InputContext", () => {
			expect.assertions(2);

			const data = createTestInstances(["ui"]);

			const uiContext = data.inputContexts.get("ui");
			assert(uiContext, "missing uiContext");

			expect(uiContext.Priority).toBe(10);
			expect(uiContext.Sink).toBeTrue();
		});

		it("should use default priority when not specified", () => {
			expect.assertions(1);

			const contexts = {
				defaults: {
					bindings: { jump: [Enum.KeyCode.Space] },
				},
			} satisfies Record<string, ContextConfig>;

			const data = createInputInstances({
				actions: TEST_ACTIONS,
				contextNames: ["defaults"],
				contexts,
				made: new Set(),
				parent: new Instance("Folder"),
			});

			const context = data.inputContexts.get("defaults");
			assert(context, "missing context");

			expect(context.Priority).toBe(1000);
		});

		it("should create an 'input' folder under the parent", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			createTestInstances(["gameplay"], parent);

			const inputFolder = parent.FindFirstChild("input");

			expect(inputFolder).toBeDefined();
			expect(classIs(inputFolder!, "Folder")).toBeTrue();
		});

		it("should parent InputContext under the 'input' folder", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const data = createTestInstances(["gameplay"], parent);

			const inputFolder = parent.FindFirstChild("input");
			assert(inputFolder, "missing inputFolder");

			const gameplayContext = data.inputContexts.get("gameplay");
			assert(gameplayContext, "missing gameplayContext");

			expect(gameplayContext.Parent).toBe(inputFolder);
			expect(inputFolder.FindFirstChild("gameplay")).toBeDefined();
		});

		it("should reuse existing 'input' folder on same parent", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			createTestInstances(["gameplay"], parent);

			createTestInstances(["ui"], parent);

			const children = parent.GetChildren().filter((child) => child.Name === "input");

			expect(children.size()).toBe(1);
		});

		it("should create one InputContext for a context that is named twice", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			createTestInstances(["gameplay", "gameplay"], parent);

			expect(parent.FindFirstChild("input")!.GetChildren()).toHaveLength(1);
		});

		it("should mark data as owned", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			expect(data.owned).toBeTrue();
		});
	});

	describe("addInputContext", () => {
		it("should add a new InputContext to existing data", () => {
			expect.assertions(3);

			const parent = new Instance("Folder");
			const data = createTestInstances(["gameplay"], parent);
			addUiContext(data);

			const uiContext = data.inputContexts.get("ui")!;

			expect(uiContext.Parent).toBe(parent.FindFirstChild("input"));
			expect(uiContext.Priority).toBe(10);
			expect(getContextActions(data, "ui").get("jump")!.Parent).toBe(uiContext);
		});

		it("should make the input folder and destroy the context of a subscribed handle", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const data = createInstanceData({ made: new Set(), owned: false, parent });
			addUiContext(data);
			const folder = parent.FindFirstChild("input")!;

			expect(folder.GetChildren()).toStrictEqual([data.inputContexts.get("ui")]);

			destroyInputInstances(data);

			expect(folder.GetChildren()).toBeEmpty();
		});

		it("should make a context when a child of another class has its name", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const data = createTestInstances(["gameplay"], parent);
			const decoy = new Instance("Folder");
			decoy.Name = "ui";
			decoy.Parent = parent.FindFirstChild("input");
			addUiContext(data);

			expect(data.inputContexts.get("ui")).never.toBe(decoy);
			expect(data.inputContexts.get("ui")!.ClassName).toBe("InputContext");
		});

		it("should fill and later destroy only the InputActions an existing context is missing", () => {
			expect.assertions(4);

			const parent = new Instance("Folder");
			const inputContext = createServerContext(parent);
			const data = createInstanceData({ made: new Set(), owned: true, parent });
			addUiContext(data);
			const jump = getContextActions(data, "ui").get("jump")!;

			expect(data.inputContexts.get("ui")).toBe(inputContext);
			expect(jump.Parent).toBe(inputContext);

			destroyInputInstances(data);

			expect(jump.Parent).toBeUndefined();
			expect(inputContext.Parent).toBeDefined();
		});

		it("should keep an InputAction the context already has", () => {
			expect.assertions(3);

			const parent = new Instance("Folder");
			const inputContext = createServerContext(parent);
			const existing = new Instance("InputAction");
			existing.Name = "jump";
			existing.Parent = inputContext;
			const data = createInstanceData({ made: new Set(), owned: true, parent });
			addUiContext(data);

			expect(getContextActions(data, "ui").get("jump")).toBe(existing);
			expect(inputContext.GetChildren()).toHaveLength(1);
			expect(data.instances).toBeEmpty();
		});

		it("should replace an InputAction that it made with one that arrives later", () => {
			expect.assertions(4);

			const parent = createFakeInstance("Folder", "parent");
			const inputContext = createFakeInstance("InputContext", "ui");
			parent.addChild(createFakeInstance("Folder", "input")).addChild(inputContext);
			const own = inputContext.addChild(createFakeInstance("InputAction", "jump"));
			const data = createInstanceData({ made: new Set([own]), owned: true, parent });
			data.instances.push(own);
			const [lateAction, onLateAction] = jest.fn<void, [string]>();
			addInputContext(data, {
				actions: TEST_ACTIONS,
				config: TEST_CONTEXTS.ui,
				contextName: "ui",
				onLateAction,
				search: [],
			});
			const other = createFakeInstance("InputAction", "jump");
			data.made.add(other);
			inputContext.addChild(other);

			expect(lateAction).never.toHaveBeenCalled();

			const jump = inputContext.addChild(createFakeInstance("InputAction", "jump"));

			expect(inputContext.GetChildren()).toStrictEqual([other, jump]);
			expect(getContextActions(data, "ui").get("jump")).toBe(jump);
			expect(lateAction.mock.calls).toStrictEqual([["jump"]]);
		});
	});

	describe("destroyInputInstances", () => {
		it("should destroy every instance that it made and leave the rest", () => {
			expect.assertions(4);

			const parent = new Instance("Folder");
			const data = createTestInstances(["gameplay", "ui"], parent);
			const other = createTestInstances(["ui"], parent);
			const jump = getContextActions(data, "gameplay").get("jump");
			assert(jump, "no jump action");
			destroyInputInstances(data);

			expect(jump.Parent).toBeUndefined();
			expect(jump.GetChildren()).toBeEmpty();
			expect(data.made).toBeEmpty();
			expect(parent.FindFirstChild("input")!.GetChildren()).toStrictEqual([
				other.inputContexts.get("ui"),
			]);
		});

		it("should stop every search", () => {
			expect.assertions(1);

			const folder = new Instance("Folder");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			const connections = [1, 2].map(() => folder.ChildAdded.Connect(() => {}));
			for (const connection of connections) {
				openSearch(data).push(connection);
			}

			destroyInputInstances(data);

			expect(connections.map((connection) => connection.Connected)).toStrictEqual([
				false,
				false,
			]);
		});
	});

	describe("stopSearch", () => {
		it("should find nothing that arrives after it", () => {
			expect.assertions(1);

			const inputContext = createFakeInstance("InputContext", "ui");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			stopSearch(data, adopt(data, inputContext));
			inputContext.addChild(createFakeInstance("InputAction", "jump"));

			expect(getContextActions(data, "ui").isEmpty()).toBeTrue();
		});
	});

	describe("adoptInputContext", () => {
		it("should index the known actions of a context that something else made", () => {
			expect.assertions(4);

			const inputContext = new Instance("InputContext");
			const jump = new Instance("InputAction");
			jump.Name = "jump";
			jump.Parent = inputContext;
			const unknown = new Instance("InputAction");
			unknown.Name = "unknown";
			unknown.Parent = inputContext;
			const decoy = new Instance("Folder");
			decoy.Name = "move";
			decoy.Parent = inputContext;

			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			adopt(data, inputContext);

			expect(getContextActions(data, "ui")).toStrictEqual(new Map([["jump", jump]]));
			expect(data.inputContexts.get("ui")).toBe(inputContext);
			expect(data.instances).toBeEmpty();
			expect(data.owned).toBeFalse();
		});

		it("should leave out an action that another handle made", () => {
			expect.assertions(1);

			const inputContext = new Instance("InputContext");
			const other = createInputAction("jump", inputContext);
			const move = createInputAction("move", inputContext);
			const data = createInstanceData({
				made: new Set([other]),
				owned: false,
				parent: new Instance("Folder"),
			});
			adopt(data, inputContext);

			expect(getContextActions(data, "ui")).toStrictEqual(new Map([["move", move]]));
		});

		it("should disable a context that ended before it arrived", () => {
			expect.assertions(1);

			const inputContext = new Instance("InputContext");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			setContextEnabled(data, { contextName: "ui", isEnabled: false });
			adopt(data, inputContext);

			expect(inputContext.Enabled).toBeFalse();
		});

		it("should keep a context enabled that started again before it arrived", () => {
			expect.assertions(1);

			const inputContext = new Instance("InputContext");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			setContextEnabled(data, { contextName: "ui", isEnabled: false });
			setContextEnabled(data, { contextName: "ui", isEnabled: true });
			adopt(data, inputContext);

			expect(inputContext.Enabled).toBeTrue();
		});

		it("should index only the known actions that arrive later", () => {
			expect.assertions(1);

			const inputContext = createFakeInstance("InputContext", "ui");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			adopt(data, inputContext);
			const jump = inputContext.addChild(createFakeInstance("InputAction", "jump"));
			inputContext.addChild(createFakeInstance("InputAction", "unknown"));
			inputContext.addChild(createFakeInstance("Folder", "move"));

			expect(getContextActions(data, "ui")).toStrictEqual(new Map([["jump", jump]]));
		});

		it("should keep an action of something else when one with its name arrives", () => {
			expect.assertions(2);

			const inputContext = createFakeInstance("InputContext", "ui");
			const first = inputContext.addChild(createFakeInstance("InputAction", "jump"));
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			adopt(data, inputContext);
			const second = inputContext.addChild(createFakeInstance("InputAction", "jump"));

			expect(getContextActions(data, "ui").get("jump")).toBe(second);
			expect(first.Parent).toBe(inputContext);
		});

		it("should destroy the context that it made when another one arrives", () => {
			expect.assertions(3);

			const parent = new Instance("Folder");
			const data = createInstanceData({ made: new Set(), owned: false, parent });
			addUiContext(data);
			const created = data.inputContexts.get("ui")!;
			const inputContext = new Instance("InputContext");
			adopt(data, inputContext);

			expect(created.Parent).toBeUndefined();
			expect(data.made).toBeEmpty();
			expect(data.inputContexts.get("ui")).toBe(inputContext);
		});

		it("should let each search find a late action of one context", () => {
			expect.assertions(1);

			const inputContext = createFakeInstance("InputContext", "ui");
			const data = createInstanceData({
				made: new Set(),
				owned: false,
				parent: new Instance("Folder"),
			});
			const first = adopt(data, inputContext);
			adopt(data, inputContext);
			stopSearch(data, first);
			const jump = inputContext.addChild(createFakeInstance("InputAction", "jump"));

			expect(getContextActions(data, "ui").get("jump")).toBe(jump);
		});

		it("should keep its own action in a context that it already uses", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const inputContext = createServerContext(parent);
			const data = createInstanceData({ made: new Set(), owned: true, parent });
			addUiContext(data);
			const jump = getContextActions(data, "ui").get("jump")!;
			adopt(data, inputContext);

			expect(jump.Parent).toBe(inputContext);
			expect(getContextActions(data, "ui").get("jump")).toBe(jump);
		});
	});

	describe("setContextEnabled", () => {
		it("should enable an InputContext", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			setContextEnabled(data, { contextName: "gameplay", isEnabled: false });
			const context = data.inputContexts.get("gameplay");
			assert(context, "missing context");

			expect(context.Enabled).toBeFalse();
		});

		it("should be a no-op for nonexistent context names", () => {
			expect.assertions(1);

			const data = createTestInstances(["gameplay"]);

			setContextEnabled(data, { contextName: "nonexistent", isEnabled: true });

			expect(data.inputContexts.has("nonexistent")).toBeFalse();
		});
	});
});
