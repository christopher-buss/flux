import { afterThis, fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type {
	BindingLike,
	BindingState,
	InputPlatform,
	RebindPlatformOptions,
	TypedBindings,
} from "#src/index";
import { bool, defineActions, direction2d, FluxCore } from "#src/index";

const ACTIONS = defineActions({ jump: bool(), move: direction2d() });

type Actions = typeof ACTIONS;
type ContextName = "gameplay" | "ui";

interface TestContext {
	readonly bindings: TypedBindings<Actions>;
	readonly priority: number;
}

type TestContexts = Record<ContextName, TestContext>;

const MOVE = {
	down: Enum.KeyCode.S,
	left: Enum.KeyCode.A,
	right: Enum.KeyCode.D,
	up: Enum.KeyCode.W,
};

const OTHER_MOVE = {
	down: Enum.KeyCode.K,
	left: Enum.KeyCode.J,
	right: Enum.KeyCode.L,
	up: Enum.KeyCode.I,
};

const D_PAD_MOVE = {
	down: Enum.KeyCode.DPadDown,
	left: Enum.KeyCode.DPadLeft,
	right: Enum.KeyCode.DPadRight,
	up: Enum.KeyCode.DPadUp,
};

const UI_CONTEXT = {
	bindings: { jump: [Enum.KeyCode.Return] },
	priority: 10,
} satisfies TestContext;

function createContexts(jump: NonNullable<TypedBindings<Actions>["jump"]>): TestContexts {
	return { gameplay: { bindings: { jump, move: [MOVE] }, priority: 0 }, ui: UI_CONTEXT };
}

const JUMP_ON_BUTTON_Y = {
	action: "jump",
	bindings: [Enum.KeyCode.ButtonY],
	platform: "gamepad",
} satisfies Omit<RebindPlatformOptions<Actions, "jump">, "handle">;

const REBIND_CONTEXTS = createContexts([Enum.KeyCode.Space]);
const PLATFORM_CONTEXTS = createContexts([Enum.KeyCode.Space, Enum.KeyCode.ButtonA]);
const PATCHED_CONTEXTS = createContexts([Enum.KeyCode.E, Enum.KeyCode.ButtonA]);
const TOUCH_CONTEXTS = createContexts([
	Enum.KeyCode.Space,
	{ uiButton: new Instance("TextButton") },
]);
const LATE_CONTEXTS = {
	...PLATFORM_CONTEXTS,
	ui: {
		bindings: { jump: [Enum.KeyCode.Return, Enum.KeyCode.ButtonStart] },
		priority: 10,
	},
} satisfies TestContexts;

function register(contexts: TestContexts, ...others: ReadonlyArray<"ui">) {
	const parent = new Instance("Folder");
	const core = new FluxCore({ actions: ACTIONS, contexts });
	const handle = core.register({ contexts: ["gameplay", ...others], parent });

	function getKeyCodes(context: ContextName, action: keyof Actions): Array<Enum.KeyCode> {
		const inputAction = parent
			.FindFirstChild("input")
			?.FindFirstChild(context)
			?.FindFirstChild(action);
		assert(inputAction, `action missing: ${context}.${action}`);
		return inputAction
			.GetChildren()
			.filter((child) => classIs(child, "InputBinding"))
			.map((child) => child.KeyCode);
	}

	function getBucket(
		action: keyof Actions,
		platform: InputPlatform,
	): ReadonlyArray<BindingLike> | undefined {
		return core.serializeBindings(handle)[action]?.[platform];
	}

	return { core, getBucket, getKeyCodes, handle, parent };
}

function load(
	contexts: TestContexts,
	saved: BindingState<Actions>,
	...others: ReadonlyArray<"ui">
) {
	const target = register(contexts, ...others);
	target.core.loadBindings(target.handle, saved);
	return target;
}

function mockWarn() {
	const spy = jest.spyOn(jest.globalEnv, "warn");
	spy.mockImplementation(() => {});
	afterThis(() => {
		spy.mockRestore();
	});
	return spy;
}

describe("rebinding", () => {
	describe("rebind", () => {
		it("should update bindings for a single action", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.F]);
		});

		it("should not affect other actions", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getKeyCodes("gameplay", "move")).toHaveLength(1);
		});

		it("should apply across every context where the action exists", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS, "ui");
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.F);
			expect(getKeyCodes("ui", "jump")).toContain(Enum.KeyCode.F);
		});

		it("should apply to contexts activated after the rebind", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			core.addContext(handle, "ui");

			expect(getKeyCodes("ui", "jump")).toContain(Enum.KeyCode.F);
		});

		it("should apply to a context adopted from instances already in the hierarchy", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle, parent } = register(REBIND_CONTEXTS);
			const jump = new Instance("InputAction");
			jump.Name = "jump";
			const inputContext = new Instance("InputContext");
			inputContext.Name = "ui";
			inputContext.Parent = parent.FindFirstChild("input");
			jump.Parent = inputContext;
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getKeyCodes("ui", "jump")).toBeEmpty();

			core.addContext(handle, "ui");

			expect(getKeyCodes("ui", "jump")).toStrictEqual([Enum.KeyCode.F]);
		});

		it("should skip an action that the newly added context does not declare", () => {
			expect.assertions(1);

			const { core, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "move", bindings: [OTHER_MOVE], handle });

			expect(() => {
				core.addContext(handle, "ui");
			}).never.toThrow();
		});

		it("should clear the touch bucket, since it replaces every platform", () => {
			expect.assertions(2);

			const { core, getBucket, handle } = register(TOUCH_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getBucket("jump", "keyboard")).toStrictEqual([Enum.KeyCode.F]);
			expect(getBucket("jump", "touch")).toStrictEqual([]);
		});
	});

	describe("subscribed handles", () => {
		type Core = ReturnType<typeof register>["core"];
		type Handle = ReturnType<typeof register>["handle"];

		it.each<[string, (core: Core, handle: Handle) => void]>([
			[
				"rebind",
				(core, handle) => {
					core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
				},
			],
			[
				"rebindAll",
				(core, handle) => {
					core.rebindAll(handle, {});
				},
			],
			[
				"rebindForPlatform",
				(core, handle) => {
					core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
				},
			],
			[
				"loadBindings",
				(core, handle) => {
					core.loadBindings(handle, {});
				},
			],
			[
				"resetBindings",
				(core, handle) => {
					core.resetBindings(handle, "jump");
				},
			],
			[
				"resetBindingsForPlatform",
				(core, handle) => {
					core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });
				},
			],
			[
				"resetAllBindings",
				(core, handle) => {
					core.resetAllBindings(handle);
				},
			],
			[
				"resetAllBindingsForPlatform",
				(core, handle) => {
					core.resetAllBindingsForPlatform(handle, "gamepad");
				},
			],
			[
				"serializeBindings",
				(core, handle) => {
					core.serializeBindings(handle);
				},
			],
		])("should throw on %s", (_, change) => {
			expect.assertions(1);

			const { parent } = register(REBIND_CONTEXTS);
			const core = new FluxCore({ actions: ACTIONS, contexts: REBIND_CONTEXTS });
			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });

			expect(() => {
				change(core, handle);
			}).toThrow("subscribed handle");
		});
	});

	describe("rebind validation", () => {
		it("should leave bindings and overrides intact when a rebind is rejected", () => {
			expect.assertions(3);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);

			expect(() => {
				core.rebind({ action: "jump", bindings: [{ pressedThreshold: 0.5 }], handle });
			}).toThrow("no input source");
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.Space]);
			expect(core.serializeBindings(handle).jump).toBeUndefined();
		});

		it("should leave bindings intact when a per-platform rebind is rejected", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);

			expect(() => {
				core.rebindForPlatform({
					action: "jump",
					bindings: [{ pressedThreshold: 0.5 }],
					handle,
					platform: "keyboard",
				});
			}).toThrow("no input source");
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should apply no overrides when any action in a full rebind is rejected", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(() => {
				core.rebindAll(handle, {
					jump: { keyboard: [Enum.KeyCode.G] },
					move: { keyboard: [{ scale: 2 }] },
				});
			}).toThrow("no input source");
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.F]);
		});
	});

	describe("rebindAll", () => {
		it("should replace all bindings", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebindAll(handle, {
				jump: { keyboard: [Enum.KeyCode.F] },
				move: { keyboard: [OTHER_MOVE] },
			});

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.F);
			expect(getKeyCodes("gameplay", "move")).toHaveLength(1);
		});

		it("should reset unspecified actions to defaults", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			core.rebindAll(handle, { move: { keyboard: [OTHER_MOVE] } });

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.Space);
		});
	});

	describe("resetBindings", () => {
		it("should restore original binding for one action", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			core.resetBindings(handle, "jump");

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.Space);
		});

		it("should clear every platform when the whole action is reset", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.resetBindings(handle, "jump");

			expect(core.serializeBindings(handle).jump).toBeUndefined();
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonA,
			]);
		});
	});

	describe("resetAllBindings", () => {
		it("should restore all original bindings", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(REBIND_CONTEXTS, "ui");
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			core.resetAllBindings(handle);

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.Space);
			expect(getKeyCodes("ui", "jump")).toContain(Enum.KeyCode.Return);
		});
	});

	describe("serializeBindings", () => {
		it("should return only overridden actions", () => {
			expect.assertions(2);

			const { core, getBucket, handle } = register(REBIND_CONTEXTS);
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });

			expect(getBucket("jump", "keyboard")).toContain(Enum.KeyCode.F);
			expect(core.serializeBindings(handle).move).toBeUndefined();
		});

		it("should return an empty record when no overrides are set", () => {
			expect.assertions(1);

			const { core, handle } = register(REBIND_CONTEXTS);

			expect(core.serializeBindings(handle)).toStrictEqual({});
		});

		it("should serialize only the platform that was rebound", () => {
			expect.assertions(3);

			const { core, getBucket, handle } = register(TOUCH_CONTEXTS);
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });

			expect(getBucket("jump", "gamepad")).toStrictEqual([Enum.KeyCode.ButtonY]);
			expect(getBucket("jump", "keyboard")).toBeUndefined();
			expect(getBucket("jump", "touch")).toBeUndefined();
		});
	});

	describe("loadBindings", () => {
		it("should restore bindings from a serialized state", () => {
			expect.assertions(1);

			const { getKeyCodes } = load(REBIND_CONTEXTS, { jump: { keyboard: [Enum.KeyCode.F] } });

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.F);
		});

		it("should round-trip a rebound action across every context", () => {
			expect.assertions(3);

			const { core, handle } = register(REBIND_CONTEXTS, "ui");
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			const { getKeyCodes } = load(REBIND_CONTEXTS, core.serializeBindings(handle), "ui");

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.F);
			expect(getKeyCodes("ui", "jump")).toContain(Enum.KeyCode.F);
			expect(getKeyCodes("gameplay", "move")).toHaveLength(1);
		});

		it("should preserve per-context defaults when no overrides were saved", () => {
			expect.assertions(2);

			const { core, handle } = register(REBIND_CONTEXTS, "ui");
			const { getKeyCodes } = load(REBIND_CONTEXTS, core.serializeBindings(handle), "ui");

			expect(getKeyCodes("gameplay", "jump")).toContain(Enum.KeyCode.Space);
			expect(getKeyCodes("ui", "jump")).toContain(Enum.KeyCode.Return);
		});

		it("should record no override for an entry with no platform buckets", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = load(REBIND_CONTEXTS, { jump: {} });

			expect(core.serializeBindings(handle).jump).toBeUndefined();
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should drop keys absent from the action map and log in dev mode", () => {
			expect.assertions(2);

			_G.__DEV__ = true;
			afterThis(() => {
				_G.__DEV__ = false;
			});
			const spy = mockWarn();
			const { core, handle } = load(
				REBIND_CONTEXTS,
				fromAny({ unknownAction: { keyboard: [Enum.KeyCode.F] } }),
			);

			expect(core.serializeBindings(handle)).toStrictEqual({});
			expect(spy).toHaveBeenCalledWith(expect.stringContaining("unknownAction"));
		});

		it("should drop keys absent from the action map without logging outside dev mode", () => {
			expect.assertions(2);

			const spy = mockWarn();
			const { core, handle } = load(
				REBIND_CONTEXTS,
				fromAny({ unknownAction: { keyboard: [Enum.KeyCode.F] } }),
			);

			expect(core.serializeBindings(handle)).toStrictEqual({});
			expect(spy).never.toHaveBeenCalled();
		});
	});

	describe("rebindForPlatform", () => {
		it("should leave the other platform's bindings intact", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY, Enum.KeyCode.ButtonX],
				handle,
				platform: "gamepad",
			});

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonY,
				Enum.KeyCode.ButtonX,
			]);
		});

		it("should order the bindings by platform and then by source order", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebind({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY, Enum.KeyCode.G, Enum.KeyCode.F],
				handle,
			});

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.G,
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonY,
			]);
		});

		it("should unbind a platform when given an empty list", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({ action: "jump", bindings: [], handle, platform: "gamepad" });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should preserve per-platform state in a context activated afterwards", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(LATE_CONTEXTS);
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.addContext(handle, "ui");

			expect(getKeyCodes("ui", "jump")).toStrictEqual([
				Enum.KeyCode.Return,
				Enum.KeyCode.ButtonY,
			]);
		});

		it("should leave the touch bucket absent", () => {
			expect.assertions(1);

			const { core, getBucket, handle } = register(TOUCH_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});

			expect(getBucket("jump", "touch")).toBeUndefined();
		});
	});

	describe("resetBindingsForPlatform", () => {
		it("should restore that platform's defaults and keep the other's override", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should drop the action entirely once its last bucket is reset", () => {
			expect.assertions(1);

			const { core, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(core.serializeBindings(handle).jump).toBeUndefined();
		});

		it("should be a no-op for a platform that was never overridden", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should be a no-op for an action with no overrides at all", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(core.serializeBindings(handle).jump).toBeUndefined();
			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonA,
			]);
		});
	});

	describe("resetAllBindingsForPlatform", () => {
		it("should restore that platform's defaults across every action", () => {
			expect.assertions(1);

			const { core, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.rebindForPlatform({
				action: "move",
				bindings: [D_PAD_MOVE],
				handle,
				platform: "gamepad",
			});
			core.resetAllBindingsForPlatform(handle, "gamepad");

			expect(core.serializeBindings(handle)).toStrictEqual({});
		});

		it("should keep the other platform's overrides", () => {
			expect.assertions(1);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			core.resetAllBindingsForPlatform(handle, "gamepad");

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should leave an action that only overrides another platform alone", () => {
			expect.assertions(1);

			const { core, getBucket, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			core.rebindForPlatform({
				action: "move",
				bindings: [D_PAD_MOVE],
				handle,
				platform: "gamepad",
			});
			core.resetAllBindingsForPlatform(handle, "gamepad");

			expect(getBucket("jump", "keyboard")).toStrictEqual([Enum.KeyCode.F]);
		});
	});

	describe("per-platform persistence", () => {
		it("should round-trip an explicitly emptied platform as unbound", () => {
			expect.assertions(2);

			const { core, getBucket, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({ action: "jump", bindings: [], handle, platform: "gamepad" });

			expect(getBucket("jump", "gamepad")).toStrictEqual([]);

			const { getKeyCodes } = load(PLATFORM_CONTEXTS, core.serializeBindings(handle));

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should round-trip an absent platform as tracking defaults", () => {
			expect.assertions(2);

			const { core, getBucket, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});

			expect(getBucket("jump", "gamepad")).toBeUndefined();

			const { getKeyCodes } = load(PLATFORM_CONTEXTS, core.serializeBindings(handle));

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should let an untouched platform inherit a patched code default", () => {
			expect.assertions(1);

			const { core, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({ ...JUMP_ON_BUTTON_Y, handle });
			const { getKeyCodes } = load(PATCHED_CONTEXTS, core.serializeBindings(handle));

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.E,
				Enum.KeyCode.ButtonY,
			]);
		});

		it("should keep a touch key code when the player rebinds the keyboard", () => {
			expect.assertions(3);

			const { core, getKeyCodes, handle } = register(
				createContexts([Enum.KeyCode.Space, Enum.KeyCode.TouchPosition]),
			);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.TouchPosition,
			]);
			expect(core.getBindingOrigin({ action: "jump", handle, platform: "touch" })).toBe(
				"default",
			);
			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "touch",
				}),
			).toStrictEqual([Enum.KeyCode.TouchPosition]);
		});

		it("should freeze a platform the player did customize against a patch", () => {
			expect.assertions(1);

			const { core, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F],
				handle,
				platform: "keyboard",
			});
			const { getKeyCodes } = load(PATCHED_CONTEXTS, core.serializeBindings(handle));

			expect(getKeyCodes("gameplay", "jump")).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
			]);
		});

		it("should keep binding order stable across a save and reload", () => {
			expect.assertions(2);

			const { core, getKeyCodes, handle } = register(PLATFORM_CONTEXTS);
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY, Enum.KeyCode.ButtonX],
				handle,
				platform: "gamepad",
			});
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.F, Enum.KeyCode.G],
				handle,
				platform: "keyboard",
			});
			const before = getKeyCodes("gameplay", "jump");
			const reloaded = load(PLATFORM_CONTEXTS, core.serializeBindings(handle));

			expect(before).toHaveLength(4);
			expect(reloaded.getKeyCodes("gameplay", "jump")).toStrictEqual(before);
		});
	});
});
