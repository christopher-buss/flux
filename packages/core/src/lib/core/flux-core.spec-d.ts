import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import { bool, defineActions, direction2d } from "../actions/define";
import type { BindingOrigin, BindingState, RebindPlatform } from "../bindings/binding-overrides";
import type { BindingForAction, BindingLike } from "../bindings/binding-types";
import type { InputPlatform } from "../bindings/classify";
import { defineContexts } from "../contexts/define";
import type { InputHandle, RegisterAsOptions, RegisterOptions } from "./core-types";
import type { FluxCoreOptions } from "./flux-core";
import { FluxCore } from "./flux-core";
import type { ActionState } from "./state/action-state-types";

const actions = defineActions({
	jump: bool(),
	move: direction2d(),
});

const contexts = defineContexts({
	gameplay: { bindings: {}, priority: 0 },
	ui: { bindings: {}, priority: 10, sink: true },
});

const core = new FluxCore({ actions, contexts });

type Core = typeof core;
type ActionName = "jump" | "move";
type ContextName = "gameplay" | "ui";
type Options = FluxCoreOptions<typeof actions, typeof contexts>;

describe("flux-core", () => {
	describe("FluxCoreOptions", () => {
		it("should require actions and contexts fields", () => {
			expectTypeOf<Options>().toHaveProperty("actions");
			expectTypeOf<Options>().toHaveProperty("contexts");
		});

		it("should not have parent field", () => {
			expectTypeOf<Options>().not.toHaveProperty("parent");
		});

		it("should have optional debug field", () => {
			expectTypeOf<Options["debug"]>().toEqualTypeOf<boolean | undefined>();
		});

		it("should accept debug option", () => {
			expectTypeOf<{
				actions: typeof actions;
				contexts: typeof contexts;
				debug: true;
			}>().toExtend<Options>();
		});

		it("should accept omitted debug option", () => {
			expectTypeOf<{
				actions: typeof actions;
				contexts: typeof contexts;
			}>().toExtend<Options>();
		});

		it("should reject missing fields", () => {
			expectTypeOf<{ actions: typeof actions }>().not.toExtend<Options>();
			expectTypeOf<{ contexts: typeof contexts }>().not.toExtend<Options>();
		});

		it("should accept correct binding shapes for action types", () => {
			const validContexts = defineContexts({
				gameplay: {
					bindings: {
						jump: [Enum.KeyCode.Space],
						move: [
							{
								down: Enum.KeyCode.S,
								left: Enum.KeyCode.A,
								right: Enum.KeyCode.D,
								up: Enum.KeyCode.W,
							},
						],
					},
					priority: 0,
				},
			});

			expectTypeOf(new FluxCore({ actions, contexts: validContexts })).toEqualTypeOf<
				FluxCore<typeof actions, "gameplay">
			>();
		});

		it("should reject wrong binding shape for action type", () => {
			const wrongContexts = defineContexts({
				gameplay: {
					bindings: { jump: [{ down: Enum.KeyCode.S, up: Enum.KeyCode.W }] },
					priority: 0,
				},
			});

			expectTypeOf(wrongContexts).not.toExtend<
				FluxCoreOptions<typeof actions, typeof wrongContexts>["contexts"]
			>();
		});
	});

	describe("FluxCore", () => {
		it("should infer the actions and the context names from the options", () => {
			expectTypeOf(core).toEqualTypeOf<FluxCore<typeof actions, ContextName>>();
		});

		describe("register", () => {
			it("should take a parent and one or more known context names", () => {
				expectTypeOf<Parameters<Core["register"]>>().toEqualTypeOf<
					[options: RegisterOptions<ContextName>]
				>();
			});

			it("should reject no context and an unknown context", () => {
				type Scope = Parameters<Core["register"]>[0];

				expectTypeOf<{
					contexts: ["ui", "gameplay"];
					parent: Instance;
				}>().toExtend<Scope>();
				expectTypeOf<{ contexts: []; parent: Instance }>().not.toExtend<Scope>();
				expectTypeOf<{ contexts: ["menu"]; parent: Instance }>().not.toExtend<Scope>();
			});

			it("should take the same options with a handle of the caller", () => {
				expectTypeOf<Parameters<Core["registerAs"]>>().toEqualTypeOf<
					[options: RegisterAsOptions<ContextName>]
				>();
				expectTypeOf<Parameters<Core["subscribeAs"]>>().toEqualTypeOf<
					[options: RegisterAsOptions<ContextName>]
				>();
			});

			it("should return an InputHandle", () => {
				expectTypeOf<ReturnType<Core["register"]>>().toEqualTypeOf<InputHandle>();
			});
		});

		describe("subscribe", () => {
			it("should take a parent and one or more known context names", () => {
				expectTypeOf<Parameters<Core["subscribe"]>>().toEqualTypeOf<
					[options: RegisterOptions<ContextName>]
				>();
			});

			it("should return a tuple of handle and cancel", () => {
				expectTypeOf<ReturnType<Core["subscribe"]>>().toEqualTypeOf<
					[InputHandle, () => void]
				>();
			});
		});

		describe("context methods", () => {
			it("should constrain addContext to known context names", () => {
				expectTypeOf<Core["addContext"]>().toEqualTypeOf<
					(handle: InputHandle, context: ContextName) => () => void
				>();
			});

			it("should constrain removeContext to known context names", () => {
				expectTypeOf<Parameters<Core["removeContext"]>[1]>().toEqualTypeOf<ContextName>();
			});

			it("should constrain hasContext to known context names", () => {
				expectTypeOf<Parameters<Core["hasContext"]>[1]>().toEqualTypeOf<ContextName>();
				expectTypeOf<ReturnType<Core["hasContext"]>>().toEqualTypeOf<boolean>();
			});

			it("should return typed context array", () => {
				expectTypeOf<ReturnType<Core["getContexts"]>>().toEqualTypeOf<
					ReadonlyArray<ContextName>
				>();
			});
		});

		describe("getState", () => {
			it("should return typed ActionState", () => {
				expectTypeOf<ReturnType<Core["getState"]>>().toEqualTypeOf<
					ActionState<typeof actions>
				>();
			});
		});

		describe("getHandleStatus", () => {
			it("should give one of the three statuses", () => {
				expectTypeOf<ReturnType<Core["getHandleStatus"]>>().toEqualTypeOf<
					"ended" | "registered" | "unknown"
				>();
			});
		});

		describe("inert reads", () => {
			it("should have the types of the reads of a handle", () => {
				expectTypeOf<ReturnType<Core["getInertState"]>>().toEqualTypeOf<
					ReturnType<Core["getState"]>
				>();
				expectTypeOf<ReturnType<Core["getInertContextInfo"]>>().toEqualTypeOf<
					ReturnType<Core["getContextInfo"]>
				>();
				expectTypeOf<Parameters<Core["getInertContextInfo"]>>().toEqualTypeOf<
					[context: ContextName]
				>();
			});
		});

		describe("getNeutralValue", () => {
			it("should narrow to the action's value type", () => {
				expectTypeOf(core.getNeutralValue("jump")).toEqualTypeOf<boolean>();
				expectTypeOf(core.getNeutralValue("move")).toEqualTypeOf<Vector2>();
			});

			it("should reject an unknown action", () => {
				expectTypeOf<Parameters<Core["getNeutralValue"]>[0]>().toEqualTypeOf<
					"jump" | "move"
				>();
			});
		});

		describe("simulateAction", () => {
			it("should accept valid action names and matching values", () => {
				expectTypeOf<Parameters<typeof core.simulateAction<"jump">>>().toEqualTypeOf<
					[
						options: {
							readonly action: "jump";
							readonly handle: InputHandle;
							readonly value: boolean;
						},
					]
				>();
				expectTypeOf<Parameters<typeof core.simulateAction<"move">>>().toEqualTypeOf<
					[
						options: {
							readonly action: "move";
							readonly handle: InputHandle;
							readonly value: Vector2;
						},
					]
				>();
			});

			it("should reject a value of another action type", () => {
				expectTypeOf<{
					action: "jump";
					handle: InputHandle;
					value: Vector2;
				}>().not.toExtend<Parameters<typeof core.simulateAction<"jump">>[0]>();
				expectTypeOf<{
					action: "move";
					handle: InputHandle;
					value: boolean;
				}>().not.toExtend<Parameters<typeof core.simulateAction<"move">>[0]>();
			});

			it("should reject invalid action on simulateAction", () => {
				expectTypeOf<Parameters<Core["simulateAction"]>[0]["action"]>().toEqualTypeOf<
					"jump" | "move"
				>();
			});
		});

		describe("binding reads", () => {
			it("should constrain getBindings to known actions and contexts", () => {
				expectTypeOf<Core["getBindings"]>().toEqualTypeOf<
					(options: {
						readonly action: ActionName;
						readonly context?: ContextName;
						readonly handle: InputHandle;
					}) => ReadonlyArray<BindingLike>
				>();
			});

			it("should give getAllBindings a key for each action", () => {
				expectTypeOf<Core["getAllBindings"]>().toEqualTypeOf<
					(
						handle: InputHandle,
						context?: ContextName,
					) => Record<ActionName, ReadonlyArray<BindingLike>>
				>();
			});

			it("should accept touch, which cannot be written per platform", () => {
				interface PlatformRead {
					readonly action: ActionName;
					readonly context?: ContextName;
					readonly handle: InputHandle;
					readonly platform: InputPlatform;
				}

				expectTypeOf<Core["getBindingOrigin"]>().toEqualTypeOf<
					(options: PlatformRead) => BindingOrigin
				>();
				expectTypeOf<Core["getBindingsForPlatform"]>().toEqualTypeOf<
					(options: PlatformRead) => ReadonlyArray<BindingLike>
				>();
			});
		});

		describe("rebind methods", () => {
			it("should constrain rebind to a known action and its binding shape", () => {
				expectTypeOf<Parameters<typeof core.rebind<"jump">>>().toEqualTypeOf<
					[
						options: {
							readonly action: "jump";
							readonly bindings: ReadonlyArray<BindingForAction<"Bool">>;
							readonly handle: InputHandle;
						},
					]
				>();
				expectTypeOf<Parameters<typeof core.rebind<"move">>[0]["bindings"]>().toEqualTypeOf<
					ReadonlyArray<BindingForAction<"Direction2D">>
				>();
				expectTypeOf<Parameters<Core["rebind"]>[0]["action"]>().toEqualTypeOf<ActionName>();
			});

			it("should reject the bindings of another action type", () => {
				type JumpKeys = ReadonlyArray<Enum.KeyCode>;
				type MoveKeys = ReadonlyArray<{ down: Enum.KeyCode; up: Enum.KeyCode }>;
				type Jump = Parameters<typeof core.rebind<"jump">>[0];
				type JumpGamepad = Parameters<typeof core.rebindForPlatform<"jump">>[0];

				expectTypeOf<{
					action: "jump";
					bindings: JumpKeys;
					handle: InputHandle;
				}>().toExtend<Jump>();
				expectTypeOf<{
					action: "jump";
					bindings: MoveKeys;
					handle: InputHandle;
				}>().not.toExtend<Jump>();
				expectTypeOf<{
					action: "jump";
					bindings: JumpKeys;
					handle: InputHandle;
					platform: "gamepad";
				}>().toExtend<JumpGamepad>();
				expectTypeOf<{
					action: "jump";
					bindings: MoveKeys;
					handle: InputHandle;
					platform: "gamepad";
				}>().not.toExtend<JumpGamepad>();
			});

			it("should constrain rebindForPlatform to a known action and a writable platform", () => {
				expectTypeOf<Parameters<typeof core.rebindForPlatform<"jump">>>().toEqualTypeOf<
					[
						options: {
							readonly action: "jump";
							readonly bindings: ReadonlyArray<BindingForAction<"Bool">>;
							readonly handle: InputHandle;
							readonly platform: RebindPlatform;
						},
					]
				>();
				expectTypeOf<
					Parameters<Core["rebindForPlatform"]>[0]["action"]
				>().toEqualTypeOf<ActionName>();
			});

			it("should load and save a typed BindingState", () => {
				type State = BindingState<typeof actions>;

				expectTypeOf<Core["rebindAll"]>().toEqualTypeOf<
					(handle: InputHandle, bindings: State) => void
				>();
				expectTypeOf<Core["loadBindings"]>().toEqualTypeOf<
					(handle: InputHandle, data: State) => void
				>();
				expectTypeOf<Core["serializeBindings"]>().toEqualTypeOf<
					(handle: InputHandle) => State
				>();
			});

			it("should constrain the resets to known actions and writable platforms", () => {
				expectTypeOf<Core["resetBindings"]>().toEqualTypeOf<
					(handle: InputHandle, action: ActionName) => void
				>();
				expectTypeOf<Core["resetBindingsForPlatform"]>().toEqualTypeOf<
					(options: {
						readonly action: ActionName;
						readonly handle: InputHandle;
						readonly platform: RebindPlatform;
					}) => void
				>();
				expectTypeOf<Core["resetAllBindings"]>().toEqualTypeOf<
					(handle: InputHandle) => void
				>();
				expectTypeOf<Core["resetAllBindingsForPlatform"]>().toEqualTypeOf<
					(handle: InputHandle, platform: RebindPlatform) => void
				>();
			});
		});

		describe("frame and lifecycle methods", () => {
			it("should accept a frame time and return nothing", () => {
				expectTypeOf<Core["update"]>().toEqualTypeOf<(deltaTime: number) => void>();
				expectTypeOf<Core["destroy"]>().toEqualTypeOf<() => void>();
				expectTypeOf<Core["unregister"]>().toEqualTypeOf<(handle: InputHandle) => void>();
			});
		});
	});

	describe("FluxCore methods", () => {
		it("should have the registration, context, binding, read and frame methods", () => {
			expectTypeOf<
				| "addContext"
				| "destroy"
				| "getAllBindings"
				| "getBindingOrigin"
				| "getBindings"
				| "getBindingsForPlatform"
				| "getContextInfo"
				| "getContexts"
				| "getHandleStatus"
				| "getInertContextInfo"
				| "getInertState"
				| "getNeutralValue"
				| "getState"
				| "hasContext"
				| "loadBindings"
				| "rebind"
				| "rebindAll"
				| "rebindForPlatform"
				| "register"
				| "registerAs"
				| "removeContext"
				| "resetAllBindings"
				| "resetAllBindingsForPlatform"
				| "resetBindings"
				| "resetBindingsForPlatform"
				| "serializeBindings"
				| "simulateAction"
				| "subscribe"
				| "subscribeAs"
				| "unregister"
				| "update"
			>().toExtend<keyof FluxCore>();
		});
	});

	describe("FluxCore generics", () => {
		it("should default Contexts to string", () => {
			expectTypeOf<
				Parameters<FluxCore["register"]>[0]["contexts"][number]
			>().toEqualTypeOf<string>();
		});
	});
});
