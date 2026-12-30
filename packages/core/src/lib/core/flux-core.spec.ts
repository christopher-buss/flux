import { afterThis, awaitDefer, fromAny, fromPartial } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { ActionMap } from "../actions/action-types";
import type { ContextConfig } from "../contexts/define";
import type { Trigger } from "../triggers/trigger-types";
import type { InputHandle } from "./core-types";
import type { FluxCoreOptions } from "./flux-core";
import { FluxCore } from "./flux-core";

const TEST_ACTIONS = {
	cursor: { type: "ViewportPosition" as const },
	jump: { type: "Bool" as const },
	look: { type: "Direction3D" as const },
	move: { type: "Direction2D" as const },
	throttle: { type: "Direction1D" as const },
} satisfies ActionMap;

const TEST_CONTEXTS = {
	gameplay: {
		bindings: {
			cursor: [Enum.KeyCode.None],
			jump: [Enum.KeyCode.Space],
			look: [Enum.KeyCode.E],
			move: [Enum.KeyCode.W],
			throttle: [Enum.KeyCode.LeftShift],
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

const RECENCY_ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

const RECENCY_CONTEXTS = {
	blocker: {
		bindings: { jump: [Enum.KeyCode.Space] },
		priority: 0,
		sink: true,
	},
	gameplay: {
		bindings: { jump: [Enum.KeyCode.Space], move: [Enum.KeyCode.W] },
		priority: 0,
	},
} satisfies Record<string, ContextConfig>;

const RESET_CONTEXTS = {
	gameplay: { bindings: { charge: [Enum.KeyCode.E] } },
} satisfies Record<string, ContextConfig>;

const SHARED_ACTIONS = {
	look: { type: "Direction3D" as const },
} satisfies ActionMap;

const SHARED_CONTEXTS = {
	primary: {
		bindings: { look: [Enum.KeyCode.E] },
		priority: 10,
	},
	secondary: {
		bindings: { look: [Enum.KeyCode.R] },
		priority: 0,
	},
} satisfies Record<string, ContextConfig>;

type TestCore = FluxCore<typeof TEST_ACTIONS, keyof typeof TEST_CONTEXTS>;
type DebugOptions = Pick<
	FluxCoreOptions<typeof TEST_ACTIONS, typeof TEST_CONTEXTS>,
	"onReplicationTimeout"
>;

function createTestCore(): TestCore {
	return new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
}

function enableDevelopmentMode(): void {
	_G.__DEV__ = true;
	afterThis(() => {
		_G.__DEV__ = false;
	});
}

function createDebugCore(options: DebugOptions = {}): TestCore {
	enableDevelopmentMode();
	return new FluxCore({
		actions: TEST_ACTIONS,
		contexts: TEST_CONTEXTS,
		debug: true,
		...options,
	});
}

function subscribeBeforeServer() {
	const parent = new Instance("Folder");
	const core = createTestCore();
	const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
	createTestCore().register({ contexts: ["gameplay"], parent });
	awaitDefer();
	awaitDefer();
	return { core, handle };
}

function subscribeToServer(...serverContexts: ReadonlyArray<"ui">) {
	const parent = new Instance("Folder");
	createTestCore().register({ contexts: ["gameplay", ...serverContexts], parent });
	const core = createTestCore();
	const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
	return { core, handle, parent };
}

function adoptBareContext() {
	const parent = new Instance("Folder");
	const core = createTestCore();
	const handle = core.register({ contexts: ["gameplay"], parent });
	const uiContext = new Instance("InputContext");
	uiContext.Name = "ui";
	uiContext.Parent = parent.FindFirstChild("input");
	core.addContext(handle, "ui");
	return { core, uiContext };
}

function getInputContext(parent: Instance, name: string): InputContext {
	const inputContext = parent.FindFirstChild("input")?.FindFirstChild(name);
	assert(
		inputContext !== undefined && classIs(inputContext, "InputContext"),
		`no context ${name}`,
	);
	return inputContext;
}

describe("fluxCore", () => {
	it("should validate unknown context names at runtime", () => {
		expect.assertions(1);

		const core = createTestCore();
		const register = () => {
			core.register({ contexts: [fromAny("nonexistent")], parent: new Instance("Folder") });
		};

		expect(register).toThrow("unknown context");
	});

	describe("register", () => {
		it("should return unique InputHandle", () => {
			expect.assertions(1);

			const core = createTestCore();
			const first = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
			const second = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});

			expect(first).never.toBe(second);
		});

		it("should set up requested contexts", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.hasContext(handle, "gameplay")).toBeTrue();
		});
	});

	describe("getState", () => {
		it("should return ActionState for registered handle", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const state = core.getState(handle);

			expect(state.pressed("jump")).toBeFalse();
			expect(state.direction2d("move")).toBe(Vector2.zero);
		});

		it("should throw for unregistered handle", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.unregister(handle);
			const getState = () => {
				core.getState(handle);
			};

			expect(getState).toThrow("handle not registered");
		});
	});

	describe("getHandleStatus", () => {
		it("should tell an ended handle from one that the core never had", () => {
			expect.assertions(5);

			const core = createTestCore();

			expect(core.getHandleStatus(fromAny(0))).toBe("unknown");

			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const [subscribed] = core.subscribe({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.getHandleStatus(handle)).toBe("registered");
			expect(core.getHandleStatus(subscribed)).toBe("registered");

			core.unregister(handle);

			expect(core.getHandleStatus(handle)).toBe("ended");
			expect(core.getHandleStatus(fromAny(999))).toBe("unknown");
		});
	});

	describe("getInertState", () => {
		it("should give a new state in which no action is enabled", () => {
			expect.assertions(4);

			const core = createTestCore();
			const state = core.getInertState();

			expect(state.pressed("jump")).toBeFalse();
			expect(state.isEnabled("jump")).toBeFalse();

			state.claim("jump");

			expect(core.getInertState().isClaimed("jump")).toBeFalse();
			expect(core.getInertState()).never.toBe(state);
		});
	});

	describe("getInertContextInfo", () => {
		it("should give the config of a context that is not active", () => {
			expect.assertions(1);

			expect(createTestCore().getInertContextInfo("ui")).toStrictEqual({
				actions: ["jump"],
				active: false,
				priority: 10,
				sink: true,
			});
		});

		it("should throw on unknown context name", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(() => core.getInertContextInfo(fromAny("nonexistent"))).toThrow(
				"unknown context",
			);
		});
	});

	describe("getNeutralValue", () => {
		it("should report false for a Bool action", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(core.getNeutralValue("jump")).toBeFalse();
		});

		it("should report zero for a Direction1D action", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(core.getNeutralValue("throttle")).toBe(0);
		});

		it("should report Vector2.zero for a Direction2D action", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(core.getNeutralValue("move")).toBe(Vector2.zero);
		});

		it("should report Vector3.zero for a Direction3D action", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(core.getNeutralValue("look")).toBe(Vector3.zero);
		});

		it("should report Vector2.zero for a ViewportPosition action", () => {
			expect.assertions(1);

			const core = createTestCore();

			expect(core.getNeutralValue("cursor")).toBe(Vector2.zero);
		});

		it("should throw for an undeclared action", () => {
			expect.assertions(1);

			const core = createTestCore();
			const getNeutralValue = () => {
				core.getNeutralValue(fromAny<keyof typeof TEST_ACTIONS, string>("missing"));
			};

			expect(getNeutralValue).toThrow("unknown action: missing");
		});
	});

	describe("unregister", () => {
		it("should release captures held on the handle", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.getState(handle).capture("jump");
			core.unregister(handle);
			core.registerAs({ contexts: ["gameplay"], handle, parent: new Instance("Folder") });
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});
	});

	describe("debugCaptures", () => {
		it("should list capture holders when debug is enabled", () => {
			expect.assertions(3);

			const core = createDebugCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const state = core.getState(handle);
			state.capture("jump", { debugLabel: "pause-menu" });

			const captures = state.debugCaptures("jump");
			const entry = captures[0];
			assert(entry, "missing entry");

			expect(captures.size()).toBe(1);
			expect(entry.label).toBe("pause-menu");
			expect(entry.traceback === "").toBeFalse();
		});

		it("should return an empty stack when debug is false", () => {
			expect.assertions(1);

			enableDevelopmentMode();
			const core = new FluxCore({
				actions: TEST_ACTIONS,
				contexts: TEST_CONTEXTS,
				debug: false,
			});
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const state = core.getState(handle);
			state.capture("jump", { debugLabel: "pause-menu" });

			expect(state.debugCaptures("jump").size()).toBe(0);
		});

		it("should return an empty stack outside development mode", () => {
			expect.assertions(1);

			_G.__DEV__ = false;
			const core = new FluxCore({
				actions: TEST_ACTIONS,
				contexts: TEST_CONTEXTS,
				debug: true,
			});
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			enableDevelopmentMode();
			const state = core.getState(handle);
			state.capture("jump", { debugLabel: "pause-menu" });

			expect(state.debugCaptures("jump")).toBeEmpty();
		});

		it("should not warn for a long-held capture", () => {
			expect.assertions(1);

			const spy = jest.spyOn(jest.globalEnv, "warn");
			spy.mockImplementation(() => {});
			afterThis(() => {
				spy.mockRestore();
			});

			const core = createDebugCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.getState(handle).capture("jump", { debugLabel: "settings-menu" });

			for (const _ of $range(1, 625)) {
				core.update(0.016);
			}

			expect(spy).never.toHaveBeenCalled();
		});
	});

	describe("addContext", () => {
		it("should create the InputContext of an added context", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const handle = core.register({ contexts: ["gameplay"], parent });
			core.addContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeTrue();
			expect(getInputContext(parent, "ui").Enabled).toBeTrue();
		});

		it("should return a callable cancel function", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const cancel = core.addContext(handle, "ui");

			expect(() => {
				cancel();
			}).never.toThrow();
		});

		it("should throw when adding already active context", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const addContext = () => {
				core.addContext(handle, "gameplay");
			};

			expect(addContext).toThrow("context already active");
		});

		it("should throw on a subscribed handle with native replication", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			createTestCore().register({ contexts: ["gameplay"], parent });
			const cores = (["native", "remote"] as const).map((transport) => {
				return new FluxCore({
					actions: TEST_ACTIONS,
					contexts: TEST_CONTEXTS,
					replication: { transport },
				});
			});
			const [addNative, addRemote] = cores.map((core) => {
				const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
				return () => {
					core.addContext(handle, "ui");
				};
			});

			expect(addNative).toThrow("native replication");
			expect(addRemote).never.toThrow();
		});

		it("should update after adopting a context whose InputActions are missing", () => {
			expect.assertions(1);

			const { core } = adoptBareContext();

			expect(() => {
				core.update(0.016);
			}).never.toThrow();
		});

		it("should create the InputActions an adopted context is missing", () => {
			expect.assertions(1);

			const { uiContext } = adoptBareContext();

			expect(uiContext.FindFirstChild("jump")).toBeDefined();
		});
	});

	describe("removeContext / hasContext / getContexts", () => {
		it("should remove context", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			core.removeContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeFalse();
		});

		it("should reject an unknown context name before checking activation", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const removeContext = () => {
				core.removeContext(handle, fromAny("typo"));
			};

			expect(removeContext).toThrow("unknown context");
		});

		it("should throw when removing inactive context", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const removeContext = () => {
				core.removeContext(handle, "ui");
			};

			expect(removeContext).toThrow("context not active");
		});

		it("should report a removed context as inactive", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});

			expect(core.getContextInfo(handle, "ui").active).toBeTrue();

			core.removeContext(handle, "ui");

			expect(core.getContextInfo(handle, "ui").active).toBeFalse();
		});

		it("should return all active contexts", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			const contexts = core.getContexts(handle);

			expect(contexts).toContain("gameplay");
			expect(contexts).toContain("ui");
		});
	});

	describe("getContextInfo", () => {
		it("should return info with active=true for an active context", () => {
			expect.assertions(4);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const info = core.getContextInfo(handle, "gameplay");

			expect(info.active).toBeTrue();
			expect(info.priority).toBe(0);
			expect(info.sink).toBeFalse();
			expect(info.actions).toContain("jump");
		});

		it("should return info with active=false for an inactive context", () => {
			expect.assertions(3);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const info = core.getContextInfo(handle, "ui");

			expect(info.active).toBeFalse();
			expect(info.priority).toBe(10);
			expect(info.sink).toBeTrue();
		});

		it("should flip active when addContext/removeContext runs", () => {
			expect.assertions(3);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.getContextInfo(handle, "ui").active).toBeFalse();

			core.addContext(handle, "ui");

			expect(core.getContextInfo(handle, "ui").active).toBeTrue();

			core.removeContext(handle, "ui");

			expect(core.getContextInfo(handle, "ui").active).toBeFalse();
		});

		it("should apply the engine default priority when priority omitted", () => {
			expect.assertions(1);

			const contexts = {
				defaulted: {
					bindings: {
						jump: [Enum.KeyCode.Space],
					},
				},
			} satisfies Record<string, ContextConfig>;
			const actions = { jump: { type: "Bool" as const } } satisfies ActionMap;
			const core = new FluxCore({ actions, contexts });
			const handle = core.register({
				contexts: ["defaulted"],
				parent: new Instance("Folder"),
			});
			const info = core.getContextInfo(handle, "defaulted");

			expect(info.priority).toBe(1000);
		});

		it("should default sink to false when omitted", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const info = core.getContextInfo(handle, "gameplay");

			expect(info.sink).toBeFalse();
		});

		it("should return all declared actions for the context", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const info = core.getContextInfo(handle, "gameplay");

			expect(info.actions.size()).toBe(5);
			expect(new Set(info.actions)).toStrictEqual(
				new Set(["cursor", "jump", "look", "move", "throttle"]),
			);
		});

		it("should throw on unknown context name", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const query = () => {
				core.getContextInfo(handle, fromAny("nonexistent"));
			};

			expect(query).toThrow("unknown context");
		});

		it("should throw on invalid handle", () => {
			expect.assertions(1);

			const core = createTestCore();
			const query = () => {
				core.getContextInfo(fromAny(999), "gameplay");
			};

			expect(query).toThrow("handle");
		});
	});

	describe("update", () => {
		it("should process pipeline for registered handles", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});

		it("should clear simulated values after update", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeFalse();
		});

		it("should default Direction1D actions to zero", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.update(0.016);

			expect(core.getState(handle).axis1d("throttle")).toBe(0);
		});

		it("should default Direction3D actions to Vector3.zero", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.update(0.016);

			expect(core.getState(handle).axis3d("look")).toBe(Vector3.zero);
		});

		it("should accumulate duration across frames", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).currentDuration("jump")).toBeCloseTo(0.032);
		});
	});

	describe("context priority", () => {
		it("should resolve higher priority context first", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});
	});

	describe("equal priority contexts", () => {
		it("should let the most recently activated context process a shared action", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: RECENCY_ACTIONS, contexts: RECENCY_CONTEXTS });
			const handle = core.register({ contexts: ["blocker"], parent: new Instance("Folder") });
			core.addContext(handle, "gameplay");
			core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
			core.update(0.016);

			expect(core.getState(handle).direction2d("move")).toStrictEqual(new Vector2(1, 0));
		});

		it("should let the most recently activated context sink the older one", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: RECENCY_ACTIONS, contexts: RECENCY_CONTEXTS });
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.addContext(handle, "blocker");
			core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
			core.update(0.016);

			expect(core.getState(handle).direction2d("move")).toBe(Vector2.zero);
		});

		it("should make a re-added context the most recently activated", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: RECENCY_ACTIONS, contexts: RECENCY_CONTEXTS });
			const handle = core.register({
				contexts: ["gameplay", "blocker"],
				parent: new Instance("Folder"),
			});
			core.removeContext(handle, "gameplay");
			core.addContext(handle, "gameplay");
			core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
			core.update(0.016);

			expect(core.getState(handle).direction2d("move")).toStrictEqual(new Vector2(1, 0));
		});

		it("should activate a repeated context name once", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: RECENCY_ACTIONS, contexts: RECENCY_CONTEXTS });
			const handle = core.register({
				contexts: ["gameplay", "gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.getContexts(handle)).toStrictEqual(["gameplay"]);
		});
	});

	describe("multi-context actions", () => {
		it("should keep processing an action after its first context is removed", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: SHARED_ACTIONS, contexts: SHARED_CONTEXTS });
			const handle = core.register({
				contexts: ["primary", "secondary"],
				parent: new Instance("Folder"),
			});
			core.removeContext(handle, "primary");
			const direction = new Vector3(0, 1, 0);
			core.simulateAction({ action: "look", handle, value: direction });
			core.update(0.016);

			expect(core.getState(handle).axis3d("look")).toBe(direction);
		});

		it("should reset an action once no active context declares it", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: SHARED_ACTIONS, contexts: SHARED_CONTEXTS });
			const handle = core.register({
				contexts: ["primary", "secondary"],
				parent: new Instance("Folder"),
			});
			core.removeContext(handle, "primary");
			core.removeContext(handle, "secondary");
			core.simulateAction({ action: "look", handle, value: new Vector3(0, 1, 0) });
			core.update(0.016);

			expect(core.getState(handle).axis3d("look")).toBe(Vector3.zero);
		});

		it("should read an adopted context's own instances", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = new FluxCore({ actions: SHARED_ACTIONS, contexts: SHARED_CONTEXTS });
			core.register({ contexts: ["primary", "secondary"], parent });
			const second = core.register({ contexts: ["secondary"], parent });
			core.addContext(second, "primary");

			expect(() => {
				core.update(0.016);
			}).never.toThrow();
		});

		it("should reset triggers once no active context declares the action", () => {
			expect.assertions(2);

			const [reset, onReset] = jest.fn<void, []>();
			const trigger = fromPartial<Trigger>({
				reset() {
					onReset();
				},
				update() {
					return "triggered";
				},
			});
			const core = new FluxCore({
				actions: {
					charge: {
						triggers: [{ create: () => trigger, type: "implicit" }],
						type: "Bool",
					},
				},
				contexts: RESET_CONTEXTS,
			});
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "charge", handle, value: true });
			core.update(0.6);
			core.removeContext(handle, "gameplay");
			core.update(0.016);

			expect(reset).toHaveBeenCalledOnce();

			core.addContext(handle, "gameplay");
			core.simulateAction({ action: "charge", handle, value: true });
			core.update(0.6);

			expect(core.getState(handle).pressed("charge")).toBeTrue();
		});

		it("should not warn when only the losing context replicated", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const [mockWarn, mockWarnFunction] = jest.fn<void, [message: string]>();
			const serverCore = new FluxCore({
				actions: SHARED_ACTIONS,
				contexts: SHARED_CONTEXTS,
			});
			serverCore.register({ contexts: ["secondary"], parent });

			enableDevelopmentMode();
			const core = new FluxCore({
				actions: SHARED_ACTIONS,
				contexts: SHARED_CONTEXTS,
				debug: true,
				onReplicationTimeout: mockWarnFunction,
			});
			core.subscribe({ contexts: ["primary", "secondary"], parent });

			for (const _ of $range(1, 313)) {
				core.update(0.016);
			}

			expect(mockWarn).never.toHaveBeenCalled();
		});
	});

	describe("default priority", () => {
		it("should use default priority when not specified", () => {
			expect.assertions(1);

			const actions = { jump: { type: "Bool" as const } } satisfies ActionMap;
			const contexts = {
				gameplay: {
					bindings: { jump: [Enum.KeyCode.Space] },
				},
				menu: {
					bindings: { jump: [Enum.KeyCode.Space] },
				},
				ui: {
					bindings: { jump: [Enum.KeyCode.Space] },
					priority: 10,
				},
			} satisfies Record<string, ContextConfig>;
			const core = new FluxCore({ actions, contexts });
			const handle = core.register({
				contexts: ["gameplay", "menu", "ui"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});
	});

	describe("overlapping bindings", () => {
		it("should process action only once across non-sink contexts", () => {
			expect.assertions(1);

			const actions = { jump: { type: "Bool" as const } } satisfies ActionMap;
			const contexts = {
				combat: {
					bindings: { jump: [Enum.KeyCode.Space] },
					priority: 5,
				},
				gameplay: {
					bindings: { jump: [Enum.KeyCode.Space] },
					priority: 0,
				},
			} satisfies Record<string, ContextConfig>;
			const core = new FluxCore({ actions, contexts });
			const handle = core.register({
				contexts: ["gameplay", "combat"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});
	});

	describe("a context that is not valid", () => {
		it("should refuse an action that the core does not have", () => {
			expect.assertions(1);

			const contexts = {
				gameplay: {
					bindings: { jump: [Enum.KeyCode.Space], removed: [Enum.KeyCode.W] },
				},
			} satisfies Record<string, ContextConfig>;

			expect(() => new FluxCore({ actions: RECENCY_ACTIONS, contexts })).toThrow(
				"unknown action: removed in context gameplay",
			);
		});

		it("should refuse a declared binding of the wrong type", () => {
			expect.assertions(1);

			const contexts = {
				gameplay: { bindings: { jump: [fromAny<Enum.KeyCode, unknown>("Space")] } },
			} satisfies Record<string, ContextConfig>;

			expect(() => new FluxCore({ actions: RECENCY_ACTIONS, contexts })).toThrow(
				'Binding for action "jump" is not a KeyCode or a config: Space',
			);
		});
	});

	describe("unbound actions", () => {
		it("should default actions not bound in any active context", () => {
			expect.assertions(1);

			const actions = {
				jump: { type: "Bool" as const },
				unbound: { type: "Bool" as const },
			} satisfies ActionMap;
			const contexts = {
				gameplay: {
					bindings: { jump: [Enum.KeyCode.Space] },
					priority: 0,
				},
			} satisfies Record<string, ContextConfig>;
			const core = new FluxCore({ actions, contexts });
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.update(0.016);

			expect(core.getState(handle).pressed("unbound")).toBeFalse();
		});
	});

	describe("context sink", () => {
		it("should block lower priority contexts when sink is true", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
			core.update(0.016);

			const state = core.getState(handle);

			expect(state.direction2d("move")).toBe(Vector2.zero);
		});
	});

	describe("simulateAction", () => {
		it("should support Direction2D values", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const direction = new Vector2(0.5, -0.3);
			core.simulateAction({ action: "move", handle, value: direction });
			core.update(0.016);

			const result = core.getState(handle).direction2d("move");

			expect(result.X).toBeCloseTo(0.5);
			expect(result.Y).toBeCloseTo(-0.3);
		});

		it("should reject a simulated value that does not match the action's type", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction({
				action: "jump",
				handle,
				value: fromAny<boolean, Vector2>(new Vector2(1, 0)),
			});
			const update = () => {
				core.update(0.016);
			};

			expect(update).toThrow(
				'simulated value for "jump" does not match its action type "Bool"',
			);
		});
	});

	describe("destroy", () => {
		it("should clean up all handles", () => {
			expect.assertions(2);

			const core = createTestCore();
			const first = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
			const second = core.register({ contexts: ["ui"], parent: new Instance("Folder") });
			core.destroy();
			const getFirstState = () => {
				core.getState(first);
			};

			const getSecondState = () => {
				core.getState(second);
			};

			expect(getFirstState).toThrow("handle not registered");
			expect(getSecondState).toThrow("handle not registered");
		});
	});

	describe("register parent", () => {
		it("should parent InputContexts under the 'input' folder", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const core = createTestCore();
			core.register({ contexts: ["gameplay"], parent });

			const inputFolder = parent.FindFirstChild("input");
			assert(inputFolder, "missing inputFolder");

			expect(classIs(inputFolder, "Folder")).toBeTrue();
			expect(inputFolder.FindFirstChild("gameplay")).toBeDefined();
		});

		it("should support different parents per handle", () => {
			expect.assertions(2);

			const parentA = new Instance("Folder");
			const parentB = new Instance("Folder");
			const core = createTestCore();
			core.register({ contexts: ["gameplay"], parent: parentA });
			core.register({ contexts: ["ui"], parent: parentB });

			const folderA = parentA.FindFirstChild("input");
			assert(folderA, "missing folderA");
			const folderB = parentB.FindFirstChild("input");
			assert(folderB, "missing folderB");

			expect(folderA.FindFirstChild("gameplay")).toBeDefined();
			expect(folderB.FindFirstChild("ui")).toBeDefined();
		});
	});

	describe("input instances", () => {
		it("should destroy instances on unregister", () => {
			expect.assertions(4);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const handle = core.register({ contexts: ["gameplay"], parent });
			const inputContext = getInputContext(parent, "gameplay");
			core.unregister(handle);

			expect(inputContext.Parent).toBeUndefined();
			expect(inputContext.GetChildren()).toBeEmpty();
			expect(parent.FindFirstChild("input")!.GetChildren()).toBeEmpty();
			expect(() => core.getState(handle)).toThrow("handle not registered");
		});

		it("should destroy the instances of every handle on destroy", () => {
			expect.assertions(2);

			const first = new Instance("Folder");
			const second = new Instance("Folder");
			const core = createTestCore();
			core.register({ contexts: ["gameplay"], parent: first });
			core.register({ contexts: ["ui"], parent: second });
			core.destroy();

			expect(first.FindFirstChild("input")!.GetChildren()).toBeEmpty();
			expect(second.FindFirstChild("input")!.GetChildren()).toBeEmpty();
		});

		it("should disable InputContext on removeContext", () => {
			expect.assertions(3);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const handle = core.register({ contexts: ["gameplay", "ui"], parent });
			core.removeContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeFalse();
			expect(getInputContext(parent, "ui").Enabled).toBeFalse();
			expect(getInputContext(parent, "gameplay").Enabled).toBeTrue();
		});
	});

	describe("subscribe", () => {
		it("should find existing InputContext instances", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			const serverCore = createTestCore();
			serverCore.register({ contexts: ["gameplay"], parent });

			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });

			expect(core.hasContext(handle, "gameplay")).toBeTrue();
		});

		it("should return cancel function that disconnects listeners", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			const context = new Instance("InputContext");
			context.Name = "gameplay";
			context.Parent = parent;

			const [, cancel] = core.subscribe({ contexts: ["gameplay"], parent });

			expect(typeIs(cancel, "function")).toBeTrue();
		});

		it("should not destroy instances on unregister", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			const inputFolder = new Instance("Folder");
			inputFolder.Name = "input";
			inputFolder.Parent = parent;

			const context = new Instance("InputContext");
			context.Name = "gameplay";
			context.Parent = inputFolder;

			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
			core.unregister(handle);

			expect(inputFolder.FindFirstChild("gameplay")).toBeDefined();
		});

		it("should auto-cancel listeners on unregister", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			const [handle, cancel] = core.subscribe({ contexts: ["gameplay"], parent });
			core.unregister(handle);

			expect(() => {
				cancel();
			}).never.toThrow();
		});

		it("should create an added context below the input folder", () => {
			expect.assertions(2);

			const { core, handle, parent } = subscribeToServer();
			core.addContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeTrue();
			expect(getInputContext(parent, "ui").Parent).toBe(parent.FindFirstChild("input"));
		});

		it("should reuse server-created InputContext instead of creating a duplicate", () => {
			expect.assertions(1);

			const { core, handle, parent } = subscribeToServer("ui");
			core.addContext(handle, "ui");
			const children = parent.FindFirstChild("input")!.GetChildren();

			expect(children.filter((child) => child.Name === "ui")).toHaveLength(1);
		});

		it("should return cancel from addContext", () => {
			expect.assertions(1);

			const { core, handle } = subscribeToServer();
			const cancel = core.addContext(handle, "ui");

			expect(() => {
				cancel();
			}).never.toThrow();
		});

		it("should re-enable context on re-add after remove", () => {
			expect.assertions(4);

			const { core, handle, parent } = subscribeToServer();
			core.addContext(handle, "ui");
			core.removeContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeFalse();
			expect(getInputContext(parent, "ui").Enabled).toBeFalse();

			core.addContext(handle, "ui");

			expect(core.hasContext(handle, "ui")).toBeTrue();
			expect(getInputContext(parent, "ui").Enabled).toBeTrue();
		});

		it("should create input folder via addContext when it does not yet exist", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
			core.addContext(handle, "ui");

			expect(getInputContext(parent, "ui").Name).toBe("ui");
		});

		it("should destroy only the added instances on unregister", () => {
			expect.assertions(2);

			const { core, handle, parent } = subscribeToServer();
			core.addContext(handle, "ui");
			core.unregister(handle);
			const folder = parent.FindFirstChild("input")!;

			expect(folder.FindFirstChild("ui")).toBeUndefined();
			expect(folder.FindFirstChild("gameplay")).toBeDefined();
		});

		it("should skip missing actions from addContext", () => {
			expect.assertions(1);

			const { core, handle } = subscribeToServer();
			core.addContext(handle, "ui");

			expect(() => {
				core.update(0.016);
			}).never.toThrow();
		});

		it("should find context added after subscribe via ChildAdded", () => {
			expect.assertions(1);

			const { core, handle } = subscribeBeforeServer();

			expect(core.hasContext(handle, "gameplay")).toBeTrue();
		});
	});

	describe("registerAs", () => {
		it("should set up requested contexts", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = fromAny<InputHandle, number>(99);
			core.registerAs({
				contexts: ["gameplay", "ui"],
				handle,
				parent: new Instance("Folder"),
			});

			expect(core.hasContext(handle, "gameplay")).toBeTrue();
			expect(core.hasContext(handle, "ui")).toBeTrue();
		});

		it("should work with simulateAction and update", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = fromAny<InputHandle, number>(7);
			core.registerAs({ contexts: ["gameplay"], handle, parent: new Instance("Folder") });
			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});

		it("should clean up via unregister", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = fromAny<InputHandle, number>(42);
			core.registerAs({ contexts: ["gameplay"], handle, parent: new Instance("Folder") });
			core.unregister(handle);
			const getState = () => {
				core.getState(handle);
			};

			expect(getState).toThrow("handle not registered");
		});

		it("should validate unknown context names", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = fromAny<InputHandle, number>(42);
			const registerAs = () => {
				core.registerAs({
					contexts: [fromAny("nonexistent")],
					handle,
					parent: new Instance("Folder"),
				});
			};

			expect(registerAs).toThrow("unknown context");
		});
	});

	describe("subscribeAs", () => {
		it("should subscribe with externally-provided handle", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			const serverCore = createTestCore();
			serverCore.register({ contexts: ["gameplay"], parent });

			const handle = fromAny<InputHandle, number>(42);
			core.subscribeAs({ contexts: ["gameplay"], handle, parent });

			expect(core.hasContext(handle, "gameplay")).toBeTrue();
		});

		it("should validate unknown context names", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = fromAny<InputHandle, number>(42);
			const subscribeAs = () => {
				core.subscribeAs({
					contexts: [fromAny("nonexistent")],
					handle,
					parent: new Instance("Folder"),
				});
			};

			expect(subscribeAs).toThrow("unknown context");
		});
	});

	describe("subscribe + update", () => {
		it("should not throw when update is called before replication", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();

			core.subscribe({ contexts: ["gameplay"], parent });

			expect(() => {
				core.update(0.016);
			}).never.toThrow();
		});

		it("should return default values for actions not yet replicated", () => {
			expect.assertions(2);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });

			core.update(0.016);

			const state = core.getState(handle);

			expect(state.pressed("jump")).toBeFalse();
			expect(state.direction2d("move")).toBe(Vector2.zero);
		});

		it("should process action after instances replicate", () => {
			expect.assertions(1);

			const { core, handle } = subscribeBeforeServer();

			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});

		it("should reject a replicated value that does not match the action's type", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();
			core.subscribe({ contexts: ["gameplay"], parent });

			const serverCore = new FluxCore({
				actions: { jump: { type: "Direction2D" as const } },
				contexts: { gameplay: { bindings: { jump: [Enum.KeyCode.Space] } } },
			});
			serverCore.register({ contexts: ["gameplay"], parent });
			awaitDefer();
			awaitDefer();

			const update = () => {
				core.update(0.016);
			};

			expect(update).toThrow(
				'InputAction "jump" returned an unexpected value type: Vector2 (expected Bool)',
			);
		});

		it("should allow simulateAction before replication", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });

			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeTrue();
		});

		it("should not retain stale state after simulateAction expires", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const core = createTestCore();
			const [handle] = core.subscribe({ contexts: ["gameplay"], parent });

			core.simulateAction({ action: "jump", handle, value: true });
			core.update(0.016);
			core.update(0.016);

			expect(core.getState(handle).pressed("jump")).toBeFalse();
		});

		it("should call onReplicationTimeout after threshold", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const [mockWarn, mockWarnFunction] = jest.fn<void, [message: string]>();
			const core = createDebugCore({ onReplicationTimeout: mockWarnFunction });

			core.subscribe({ contexts: ["gameplay"], parent });

			for (const _ of $range(1, 313)) {
				core.update(0.016);
			}

			expect(mockWarn).toHaveBeenCalledWith(expect.any("string"));
		});

		it("should warn only once per action", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const [mockWarn, mockWarnFunction] = jest.fn<void, [message: string]>();
			enableDevelopmentMode();
			const core = new FluxCore({
				actions: { jump: { type: "Bool" as const } },
				contexts: {
					gameplay: { bindings: { jump: [Enum.KeyCode.Space] }, priority: 0 },
				},
				debug: true,
				onReplicationTimeout: mockWarnFunction,
			});

			core.subscribe({ contexts: ["gameplay"], parent });

			for (const _ of $range(1, 625)) {
				core.update(0.016);
			}

			expect(mockWarn).toHaveBeenCalledOnce();
		});

		it("should not warn if action replicates before timeout", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const [mockWarn, mockWarnFunction] = jest.fn<void, [message: string]>();
			const core = createDebugCore({ onReplicationTimeout: mockWarnFunction });

			core.subscribe({ contexts: ["gameplay"], parent });
			core.update(0.016);
			core.update(0.016);

			const serverCore = createTestCore();
			serverCore.register({ contexts: ["gameplay"], parent });
			awaitDefer();
			awaitDefer();

			for (const _ of $range(1, 625)) {
				core.update(0.016);
			}

			expect(mockWarn).never.toHaveBeenCalled();
		});

		it("should not warn when debug is false", () => {
			expect.assertions(1);

			const parent = new Instance("Folder");
			const [mockWarn, mockWarnFunction] = jest.fn<void, [message: string]>();
			enableDevelopmentMode();
			const core = new FluxCore({
				actions: TEST_ACTIONS,
				contexts: TEST_CONTEXTS,
				debug: false,
				onReplicationTimeout: mockWarnFunction,
			});

			core.subscribe({ contexts: ["gameplay"], parent });

			for (const _ of $range(1, 625)) {
				core.update(0.016);
			}

			expect(mockWarn).never.toHaveBeenCalled();
		});

		it("should warn via global warn when no callback is provided", () => {
			expect.assertions(1);

			const spy = jest.spyOn(jest.globalEnv, "warn");
			spy.mockImplementation(() => {});
			afterThis(() => {
				spy.mockRestore();
			});

			const parent = new Instance("Folder");
			enableDevelopmentMode();
			const core = new FluxCore({
				actions: { jump: { type: "Bool" as const } },
				contexts: {
					gameplay: { bindings: { jump: [Enum.KeyCode.Space] }, priority: 0 },
				},
				debug: true,
			});

			core.subscribe({ contexts: ["gameplay"], parent });

			for (const _ of $range(1, 313)) {
				core.update(0.016);
			}

			const firstArgument = spy.mock.calls[0]![0];

			expect(firstArgument).toStrictEqual(expect.stringContaining("jump"));
		});
	});

	describe("getBindings", () => {
		it("should return default bindings when no overrides exist", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.getBindings({ action: "jump", handle })).toContain(Enum.KeyCode.Space);
		});

		it("should return a frozen array, since the read aliases core state", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const declared = core.getBindings({ action: "jump", context: "gameplay", handle });
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			const override = core.getBindingsForPlatform({
				action: "jump",
				handle,
				platform: "keyboard",
			});

			expect(table.isfrozen(declared)).toBeTrue();
			expect(table.isfrozen(override)).toBeTrue();
		});

		it("should return overridden bindings until resetBindings", () => {
			expect.assertions(3);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			const overridden = core.getBindings({ action: "jump", handle });

			expect(overridden).toContain(Enum.KeyCode.F);
			expect(overridden).never.toContain(Enum.KeyCode.Space);

			core.resetBindings(handle, "jump");

			expect(core.getBindings({ action: "jump", handle })).toContain(Enum.KeyCode.Space);
		});

		it("should compose the bindings of a platform rebind", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle,
				platform: "gamepad",
			});

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonY,
			]);
		});

		it("should scope to a single context when context is provided", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});

			expect(core.getBindings({ action: "jump", context: "gameplay", handle })).toContain(
				Enum.KeyCode.Space,
			);
			expect(core.getBindings({ action: "jump", context: "ui", handle })).toContain(
				Enum.KeyCode.Return,
			);
		});

		it("should merge from all active contexts when no context is given", () => {
			expect.assertions(2);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			const bindings = core.getBindings({ action: "jump", handle });

			expect(bindings).toContain(Enum.KeyCode.Space);
			expect(bindings).toContain(Enum.KeyCode.Return);
		});

		it("should return empty array for action not in a specific context", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});

			expect(core.getBindings({ action: "move", context: "ui", handle })).toHaveLength(0);
		});

		it("should throw for unregistered handle", () => {
			expect.assertions(1);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.unregister(handle);

			expect(() => {
				core.getBindings({ action: "jump", handle });
			}).toThrow("handle not registered");
		});

		it("should deduplicate bindings shared across contexts", () => {
			expect.assertions(1);

			const core = new FluxCore({ actions: RECENCY_ACTIONS, contexts: RECENCY_CONTEXTS });
			const handle = core.register({
				contexts: ["blocker", "gameplay"],
				parent: new Instance("Folder"),
			});

			expect(core.getBindings({ action: "jump", handle })).toHaveLength(1);
		});
	});

	describe("a second core in development mode", () => {
		it("should warn only while the first core still runs, and name its origin", () => {
			expect.assertions(3);

			enableDevelopmentMode();
			const warned = jest.spyOn(jest.globalEnv, "warn");
			warned.mockImplementation(() => {});
			afterThis(() => {
				warned.mockRestore();
			});
			function runTogether(...cores: ReadonlyArray<TestCore>): void {
				for (const _ of $range(1, 60)) {
					for (const core of cores) {
						core.update(0.016);
					}
				}
			}

			const replaced = createTestCore();
			const live = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
			replaced.destroy();
			runTogether(replaced, live);

			expect(warned).never.toHaveBeenCalled();

			runTogether(live, createTestCore());

			expect(warned).toHaveBeenCalledOnce();
			expect(warned).toHaveBeenCalledWith(
				expect.stringMatching("First core made at:\n[^\n]*flux%-core%.spec"),
			);
		});
	});

	describe("binding overrides", () => {
		function registerGameplay() {
			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			return { core, handle };
		}

		it("should replace every override with the loaded state", () => {
			expect.assertions(2);

			const { core, handle } = registerGameplay();
			core.rebind({ action: "throttle", bindings: [Enum.KeyCode.F], handle });
			core.loadBindings(handle, { jump: { gamepad: [Enum.KeyCode.ButtonY] } });

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonY,
			]);
			expect(core.getBindings({ action: "throttle", handle })).toStrictEqual([
				Enum.KeyCode.LeftShift,
			]);
		});

		it("should replace every override with the bindings of rebindAll", () => {
			expect.assertions(2);

			const { core, handle } = registerGameplay();
			core.rebind({ action: "throttle", bindings: [Enum.KeyCode.F], handle });
			core.rebindAll(handle, { jump: { keyboard: [Enum.KeyCode.G] } });

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([Enum.KeyCode.G]);
			expect(core.getBindings({ action: "throttle", handle })).toStrictEqual([
				Enum.KeyCode.LeftShift,
			]);
		});

		it("should give every action its declared bindings after resetAllBindings", () => {
			expect.assertions(2);

			const { core, handle } = registerGameplay();
			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			core.rebind({ action: "throttle", bindings: [Enum.KeyCode.G], handle });
			core.resetAllBindings(handle);

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([
				Enum.KeyCode.Space,
			]);
			expect(core.getBindings({ action: "throttle", handle })).toStrictEqual([
				Enum.KeyCode.LeftShift,
			]);
		});

		it("should reset one platform and keep the overrides of the other", () => {
			expect.assertions(1);

			const { core, handle } = registerGameplay();
			core.rebindAll(handle, {
				jump: { gamepad: [Enum.KeyCode.ButtonY], keyboard: [Enum.KeyCode.F] },
			});
			core.resetAllBindingsForPlatform(handle, "gamepad");

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([Enum.KeyCode.F]);
		});

		it("should reset one action on one platform", () => {
			expect.assertions(2);

			const { core, handle } = registerGameplay();
			core.rebindAll(handle, {
				jump: { gamepad: [Enum.KeyCode.ButtonY], keyboard: [Enum.KeyCode.F] },
				throttle: { gamepad: [Enum.KeyCode.ButtonR2] },
			});
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(core.getBindings({ action: "jump", handle })).toStrictEqual([Enum.KeyCode.F]);
			expect(core.getBindings({ action: "throttle", handle })).toStrictEqual([
				Enum.KeyCode.LeftShift,
				Enum.KeyCode.ButtonR2,
			]);
		});
	});

	describe("getAllBindings", () => {
		it("should return all actions with their effective bindings", () => {
			expect.assertions(4);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			const defaults = core.getAllBindings(handle);

			expect(defaults.jump).toContain(Enum.KeyCode.Space);
			expect(defaults.move).toContain(Enum.KeyCode.W);

			core.rebind({ action: "jump", bindings: [Enum.KeyCode.F], handle });
			const rebound = core.getAllBindings(handle);

			expect(rebound.jump).toContain(Enum.KeyCode.F);
			expect(rebound.move).toContain(Enum.KeyCode.W);
		});

		it("should scope to a single context when context is provided", () => {
			expect.assertions(3);

			const core = createTestCore();
			const handle = core.register({
				contexts: ["gameplay", "ui"],
				parent: new Instance("Folder"),
			});
			const uiBindings = core.getAllBindings(handle, "ui");

			expect(uiBindings.jump).toContain(Enum.KeyCode.Return);
			expect(uiBindings.move).toHaveLength(0);
			expect(uiBindings.cursor).toHaveLength(0);
		});
	});
});
