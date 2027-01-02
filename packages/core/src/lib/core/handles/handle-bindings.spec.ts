import { afterThis, fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { ActionMap } from "../../actions/action-types";
import type { ContextConfig } from "../../contexts/define";
import type { InputInstanceData } from "../instances/input-instances";
import { HandleBindings } from "./handle-bindings";

const ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

const CONTEXTS = {
	gameplay: {
		bindings: {
			jump: [Enum.KeyCode.Space, Enum.KeyCode.ButtonA],
			move: [Enum.KeyCode.W],
		},
	},
	ui: {
		bindings: { jump: [Enum.KeyCode.Return] },
	},
} satisfies Record<string, ContextConfig>;

type ContextName = keyof typeof CONTEXTS;
type ActionName = keyof typeof ACTIONS;

const DEFAULT_JUMP = [Enum.KeyCode.Space, Enum.KeyCode.ButtonA];

function createInstances(): InputInstanceData {
	const actionsByContext = new Map<string, Map<string, InputAction>>([
		[
			"gameplay",
			new Map([
				["jump", new Instance("InputAction")],
				["move", new Instance("InputAction")],
			]),
		],
		["ui", new Map([["jump", new Instance("InputAction")]])],
	]);

	return {
		actionsByContext,
		enabledByContext: new Map<string, boolean>(),
		inputContexts: new Map<string, InputContext>(),
		instances: [],
		made: new Set<Instance>(),
		owned: true,
		parent: new Instance("Folder"),
		searches: new Set(),
	};
}

function createBindings(activeNames: ReadonlyArray<ContextName> = ["gameplay", "ui"]) {
	const instances = createInstances();
	const bindings = new HandleBindings({
		actions: ACTIONS,
		activeContexts: {
			list() {
				return activeNames;
			},
		},
		contexts: CONTEXTS,
		instances,
	});
	bindings.resetAll();

	function getInputAction(context: ContextName, action: ActionName): InputAction {
		return instances.actionsByContext.get(context)!.get(action)!;
	}

	function getKeyCodes(context: ContextName, action: ActionName): Array<Enum.KeyCode> {
		return getInputAction(context, action)
			.GetChildren()
			.filter((child) => classIs(child, "InputBinding"))
			.map((child) => child.KeyCode);
	}

	return { bindings, getInputAction, getKeyCodes, instances };
}

function mockWarn() {
	const spy = jest.spyOn(jest.globalEnv, "warn");
	spy.mockImplementation(() => {});
	afterThis(() => {
		spy.mockRestore();
	});
	return spy;
}

describe("handle-bindings", () => {
	describe("get", () => {
		it("should return the declared array of a named context", () => {
			expect.assertions(1);

			const { bindings } = createBindings();

			expect(bindings.get("jump", "gameplay")).toBe(CONTEXTS.gameplay.bindings.jump);
		});

		it("should merge the active contexts in order and drop repeated bindings", () => {
			expect.assertions(2);

			const { bindings } = createBindings(["ui", "gameplay", "ui"]);

			expect(bindings.get("jump", undefined)).toStrictEqual([
				Enum.KeyCode.Return,
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonA,
			]);
			expect(createBindings(["ui"]).bindings.get("move", undefined)).toStrictEqual([]);
		});

		it("should return the override of the player", () => {
			expect.assertions(1);

			const { bindings } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);

			expect(bindings.get("jump", "ui")).toStrictEqual([Enum.KeyCode.F]);
		});

		it("should reject an unknown context", () => {
			expect.assertions(1);

			const { bindings } = createBindings();

			expect(() => bindings.get("jump", "typo")).toThrow("unknown context: typo");
		});
	});

	describe("getAll", () => {
		it("should read every action from the scope", () => {
			expect.assertions(2);

			const { bindings } = createBindings(["gameplay"]);

			expect(bindings.getAll(undefined)).toStrictEqual({
				jump: DEFAULT_JUMP,
				move: [Enum.KeyCode.W],
			});
			expect(bindings.getAll("ui")).toStrictEqual({ jump: [Enum.KeyCode.Return], move: [] });
		});
	});

	describe("getForPlatform", () => {
		it("should return the bindings of one platform in the scope", () => {
			expect.assertions(2);

			const { bindings } = createBindings();

			expect(
				bindings.getForPlatform({ action: "jump", platform: "keyboard" }, undefined),
			).toStrictEqual([Enum.KeyCode.Space, Enum.KeyCode.Return]);
			expect(
				bindings.getForPlatform({ action: "jump", platform: "keyboard" }, "ui"),
			).toStrictEqual([Enum.KeyCode.Return]);
		});
	});

	describe("getOrigin", () => {
		it("should tell a default from an override", () => {
			expect.assertions(2);

			const { bindings } = createBindings();
			bindings.rebindForPlatform({ action: "jump", platform: "gamepad" }, []);

			expect(bindings.getOrigin({ action: "jump", platform: "gamepad" }, "ui")).toBe(
				"override",
			);
			expect(bindings.getOrigin({ action: "jump", platform: "keyboard" }, "ui")).toBe(
				"default",
			);
		});

		it("should put the declaration of a named context before the override", () => {
			expect.assertions(1);

			const { bindings } = createBindings();
			bindings.rebind("move", [Enum.KeyCode.Up]);

			expect(bindings.getOrigin({ action: "move", platform: "keyboard" }, "ui")).toBe(
				"undeclared",
			);
		});

		it("should give an override that no active context declares", () => {
			expect.assertions(2);

			const { bindings } = createBindings(["ui"]);
			bindings.rebindForPlatform({ action: "move", platform: "keyboard" }, [Enum.KeyCode.Up]);

			expect(bindings.getOrigin({ action: "move", platform: "keyboard" }, undefined)).toBe(
				"override",
			);
			expect(bindings.getOrigin({ action: "move", platform: "gamepad" }, undefined)).toBe(
				"undeclared",
			);
		});

		it("should look for the action in each active context", () => {
			expect.assertions(2);

			const { bindings: declared } = createBindings(["ui", "gameplay"]);
			const { bindings: undeclared } = createBindings(["ui"]);

			expect(declared.getOrigin({ action: "move", platform: "keyboard" }, undefined)).toBe(
				"default",
			);
			expect(undeclared.getOrigin({ action: "move", platform: "keyboard" }, undefined)).toBe(
				"undeclared",
			);
		});
	});

	describe("rebind", () => {
		it("should replace the bindings of one action in every context", () => {
			expect.assertions(4);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.ButtonY, Enum.KeyCode.F]);

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonY,
			]);
			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.F, Enum.KeyCode.ButtonY]);
			expect(getKeyCodes("gameplay", "move")).toStrictEqual([Enum.KeyCode.W]);
			expect(bindings.serialize()).toStrictEqual({
				jump: { gamepad: [Enum.KeyCode.ButtonY], keyboard: [Enum.KeyCode.F], touch: [] },
			});
		});

		it("should store a touch binding", () => {
			expect.assertions(1);

			const { bindings } = createBindings();
			bindings.rebind("jump", [{ pointerIndex: 2 }]);

			expect(bindings.serialize()).toStrictEqual({
				jump: { gamepad: [], keyboard: [], touch: [{ pointerIndex: 2 }] },
			});
		});
	});

	describe("rebindForPlatform", () => {
		it("should keep the defaults of the other platforms in each context", () => {
			expect.assertions(3);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebindForPlatform({ action: "jump", platform: "gamepad" }, [
				Enum.KeyCode.ButtonY,
			]);

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonY,
			]);
			expect(getKeyCodes("ui", "jump")).toStrictEqual([
				Enum.KeyCode.Return,
				Enum.KeyCode.ButtonY,
			]);
			expect(bindings.serialize()).toStrictEqual({
				jump: { gamepad: [Enum.KeyCode.ButtonY] },
			});
		});
	});

	describe("rebind and rebindForPlatform", () => {
		it("should refuse an unknown action and change nothing", () => {
			expect.assertions(3);

			const { bindings } = createBindings();
			const action = fromAny<"jump", string>("missing");

			expect(() => {
				bindings.rebind(action, [Enum.KeyCode.F]);
			}).toThrow("unknown action: missing");
			expect(() => {
				bindings.rebindForPlatform({ action, platform: "gamepad" }, [Enum.KeyCode.ButtonY]);
			}).toThrow("unknown action: missing");
			expect(bindings.serialize()).toStrictEqual({});
		});
	});

	describe("load", () => {
		it("should replace every override", () => {
			expect.assertions(3);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);
			bindings.load({ move: { keyboard: [Enum.KeyCode.Up] } });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual(DEFAULT_JUMP);
			expect(getKeyCodes("gameplay", "move")).toStrictEqual([Enum.KeyCode.Up]);
			expect(bindings.serialize()).toStrictEqual({ move: { keyboard: [Enum.KeyCode.Up] } });
		});

		it("should change nothing when a binding is not valid", () => {
			expect.assertions(3);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);

			expect(() => {
				bindings.load({ jump: {}, move: { gamepad: [{}] } });
			}).toThrow('Binding for action "move" has no input source');
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.F]);
			expect(bindings.serialize().jump).toBeDefined();
		});

		it("should drop an unknown action and name it in development mode", () => {
			expect.assertions(3);

			_G.__DEV__ = true;
			afterThis(() => {
				_G.__DEV__ = false;
			});
			const spy = mockWarn();
			const { bindings } = createBindings();
			bindings.load(fromAny({ jump: { keyboard: [] }, removed: { keyboard: [{}] } }));

			expect(bindings.serialize()).toStrictEqual({ jump: { keyboard: [] } });
			expect(spy).toHaveBeenCalledOnce();
			expect(spy).toHaveBeenCalledWith(
				"[flux] dropping unknown action from loaded bindings: removed",
			);
		});

		it("should drop an unknown action with no warning outside development mode", () => {
			expect.assertions(2);

			const spy = mockWarn();
			const { bindings } = createBindings();
			bindings.load(fromAny({ removed: { keyboard: [Enum.KeyCode.F] } }));

			expect(bindings.serialize()).toStrictEqual({});
			expect(spy).never.toHaveBeenCalled();
		});
	});

	describe("a binding that is not valid", () => {
		it.each<[string, unknown]>([
			["has no input source", {}],
			["is not a KeyCode or a config: Enum.Material.Wood", Enum.Material.Wood],
			["has an unknown key: threshold", { keyCode: Enum.KeyCode.G, threshold: 0.5 }],
			["has a wrong pressedThreshold", { keyCode: Enum.KeyCode.G, pressedThreshold: "x" }],
		])("should change nothing when a binding %s", (message, binding) => {
			expect.assertions(5);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);
			const before = bindings.serialize();
			const invalid = fromAny<Array<Enum.KeyCode>, unknown>([Enum.KeyCode.H, binding]);

			expect(() => {
				bindings.rebind("jump", invalid);
			}).toThrow(`Binding for action "jump" ${message}`);
			expect(() => {
				bindings.rebindForPlatform({ action: "jump", platform: "keyboard" }, invalid);
			}).toThrow(`Binding for action "jump" ${message}`);
			expect(() => {
				bindings.load({ jump: { keyboard: invalid } });
			}).toThrow(`Binding for action "jump" ${message}`);
			expect(bindings.serialize()).toStrictEqual(before);
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.F]);
		});
	});

	describe("reset", () => {
		it("should give one action its defaults in each context", () => {
			expect.assertions(3);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);
			bindings.rebind("move", [Enum.KeyCode.Up]);
			bindings.reset("jump");

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual(DEFAULT_JUMP);
			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.Return]);
			expect(getKeyCodes("gameplay", "move")).toStrictEqual([Enum.KeyCode.Up]);
		});

		it("should leave an action with no bindings that its context does not declare", () => {
			expect.assertions(1);

			const { bindings, getInputAction, instances } = createBindings();
			const extra = getInputAction("gameplay", "move");
			instances.actionsByContext.set("ui", new Map([["move", extra]]));
			instances.actionsByContext.delete("gameplay");
			bindings.reset("move");

			expect(extra.GetChildren()).toBeEmpty();
		});
	});

	describe("resetAll", () => {
		it("should give every action its defaults", () => {
			expect.assertions(3);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);
			bindings.rebind("move", [Enum.KeyCode.Up]);
			bindings.resetAll();

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual(DEFAULT_JUMP);
			expect(getKeyCodes("gameplay", "move")).toStrictEqual([Enum.KeyCode.W]);
			expect(bindings.serialize()).toStrictEqual({});
		});
	});

	describe("resetForPlatform", () => {
		it("should keep the override of the other platform", () => {
			expect.assertions(1);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F, Enum.KeyCode.ButtonY]);
			bindings.resetForPlatform({ action: "jump", platform: "gamepad" });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should keep the instances when the platform has no override", () => {
			expect.assertions(1);

			const { bindings, getInputAction } = createBindings();
			const inputAction = getInputAction("gameplay", "jump");
			const before = inputAction.GetChildren();
			bindings.resetForPlatform({ action: "jump", platform: "gamepad" });

			expect(inputAction.GetChildren()[0]).toBe(before[0]);
		});
	});

	describe("resetAllForPlatform", () => {
		it("should reset the platform for every action", () => {
			expect.assertions(2);

			const { bindings, getKeyCodes } = createBindings();
			bindings.rebindForPlatform({ action: "jump", platform: "keyboard" }, [Enum.KeyCode.F]);
			bindings.rebindForPlatform({ action: "jump", platform: "gamepad" }, []);
			bindings.rebindForPlatform({ action: "move", platform: "gamepad" }, []);
			bindings.resetAllForPlatform("gamepad");

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
			expect(bindings.serialize()).toStrictEqual({ jump: { keyboard: [Enum.KeyCode.F] } });
		});
	});

	describe("applyToAction", () => {
		it("should apply the override of a known action only", () => {
			expect.assertions(3);

			const { bindings, getInputAction, getKeyCodes } = createBindings();
			bindings.rebind("jump", [Enum.KeyCode.F]);
			const late = getInputAction("ui", "jump");
			late.ClearAllChildren();
			const move = getInputAction("gameplay", "move").GetChildren()[0];
			bindings.applyToAction("ui", "typo");
			bindings.applyToAction("gameplay", "move");

			expect(late.GetChildren()).toBeEmpty();
			expect(getInputAction("gameplay", "move").GetChildren()[0]).toBe(move);

			bindings.applyToAction("ui", "jump");

			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.F]);
		});
	});

	describe("applyToContext", () => {
		it("should apply the overrides to the named context only", () => {
			expect.assertions(4);

			const { bindings, getInputAction, getKeyCodes, instances } = createBindings();
			const { actionsByContext } = instances;
			const late = actionsByContext.get("ui")!;
			actionsByContext.delete("ui");
			bindings.rebind("jump", [Enum.KeyCode.F]);
			bindings.rebind("move", [Enum.KeyCode.Up]);
			actionsByContext.set("ui", late);
			const gameplayBinding = getInputAction("gameplay", "jump").GetChildren()[0];

			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.Return]);

			bindings.applyToContext("ui");

			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.F]);
			expect(getInputAction("gameplay", "jump").GetChildren()[0]).toBe(gameplayBinding);
			expect(getInputAction("gameplay", "jump").GetChildren()).toHaveLength(1);
		});

		it("should keep the instances of an action with no override", () => {
			expect.assertions(1);

			const { bindings, getInputAction } = createBindings();
			const before = getInputAction("ui", "jump").GetChildren()[0];
			bindings.applyToContext("ui");

			expect(getInputAction("ui", "jump").GetChildren()[0]).toBe(before);
		});
	});
});
