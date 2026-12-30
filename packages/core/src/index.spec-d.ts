import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type * as Entry from "./index";
import type {
	ActionConfig,
	ActionType,
	BindingLike,
	ContextConfig,
	InputHandle,
	InputPlatform,
	InputPlatformListener,
	Modifier,
	ModifierContext,
	TypedTrigger,
} from "./index";

describe("index", () => {
	describe("flux entry types", () => {
		it("should export the definition functions", () => {
			expectTypeOf<
				| "blocker"
				| "bool"
				| "deadZone"
				| "defineActions"
				| "defineContexts"
				| "direction1d"
				| "direction2d"
				| "direction3d"
				| "doubleTap"
				| "explicit"
				| "hold"
				| "implicit"
				| "negate"
				| "position2d"
				| "scale"
				| "tap"
			>().toExtend<keyof typeof Entry>();
		});

		it("should export the binding classification functions", () => {
			expectTypeOf<"classifyBinding" | "isInputPlatform">().toExtend<keyof typeof Entry>();
		});

		it("should export the input platform functions", () => {
			expectTypeOf<typeof Entry.getInputPlatform>().toEqualTypeOf<() => InputPlatform>();
			expectTypeOf<typeof Entry.onInputPlatformChanged>().toEqualTypeOf<
				(listener: InputPlatformListener) => () => void
			>();
			expectTypeOf<typeof Entry.setInputPlatformOverride>().toEqualTypeOf<
				(platform: InputPlatform | undefined) => void
			>();
		});

		it("should give an action its modifiers and triggers", () => {
			expectTypeOf<ActionConfig["modifiers"]>().toEqualTypeOf<
				ReadonlyArray<Modifier> | undefined
			>();
			expectTypeOf<ActionConfig["triggers"]>().toEqualTypeOf<
				ReadonlyArray<TypedTrigger> | undefined
			>();
		});

		it("should map each action name of a context to its bindings", () => {
			expectTypeOf<ContextConfig["bindings"]>().toEqualTypeOf<
				Record<string, ReadonlyArray<BindingLike>>
			>();
		});

		it("should pass the consumer handle to a modifier", () => {
			expectTypeOf<ModifierContext["handle"]>().toEqualTypeOf<InputHandle>();
		});
	});

	describe("core", () => {
		it("should make a core from its options", () => {
			type Actions = Record<"jump", ActionConfig<"Bool">>;

			expectTypeOf<
				ConstructorParameters<typeof Entry.FluxCore<Actions, "gameplay">>
			>().toEqualTypeOf<
				[options: Entry.FluxCoreOptions<Actions, Record<"gameplay", ContextConfig>>]
			>();
		});

		it("should export the options of the core methods", () => {
			type Core = Entry.FluxCore<Record<"jump", ActionConfig<"Bool">>, "gameplay">;

			expectTypeOf<Parameters<Core["register"]>>().toEqualTypeOf<
				[options: Entry.RegisterOptions<"gameplay">]
			>();
			expectTypeOf<Parameters<Core["registerAs"]>>().toEqualTypeOf<
				[options: Entry.RegisterAsOptions<"gameplay">]
			>();
			expectTypeOf<Parameters<Core["simulateAction"]>[0]>().toEqualTypeOf<
				Entry.SimulateActionOptions<Record<"jump", ActionConfig<"Bool">>, "jump">
			>();
			expectTypeOf<Entry.GetPlatformBindingsOptions<Entry.ActionMap, "gameplay">>().toExtend<
				Entry.GetBindingsOptions<Entry.ActionMap, "gameplay">
			>();
			expectTypeOf<Entry.RebindPlatformOptions<Entry.ActionMap, "jump">>().toExtend<
				Entry.RebindOptions<Entry.ActionMap, "jump">
			>();
			expectTypeOf<
				Entry.ResetPlatformOptions<Entry.ActionMap>["platform"]
			>().toEqualTypeOf<Entry.RebindPlatform>();
		});

		it("should take the options of FluxCore", () => {
			expectTypeOf<
				Entry.FluxCoreOptions<Entry.ActionMap, Record<string, ContextConfig>>["debug"]
			>().toEqualTypeOf<boolean | undefined>();
		});
	});

	describe("binding overrides", () => {
		it("should export the form of a save and its parts", () => {
			expectTypeOf<Entry.BindingState>().toEqualTypeOf<
				Partial<Record<string, Entry.PlatformBindings>>
			>();
			expectTypeOf<keyof Entry.PlatformBindings>().toEqualTypeOf<InputPlatform>();
			expectTypeOf<Entry.RebindPlatform>().toEqualTypeOf<"gamepad" | "keyboard">();
			expectTypeOf<Entry.BindingOrigin>().toEqualTypeOf<
				"default" | "override" | "undeclared"
			>();
		});
	});

	describe("replication", () => {
		it("should export the option of FluxCore and its transport", () => {
			expectTypeOf<
				Entry.FluxCoreOptions<Entry.ActionMap, Record<string, ContextConfig>>["replication"]
			>().toEqualTypeOf<Entry.ReplicationConfig | undefined>();
			expectTypeOf<
				Entry.ReplicationConfig["transport"]
			>().toEqualTypeOf<Entry.ReplicationTransport>();
			expectTypeOf<Entry.ReplicationTransport>().toEqualTypeOf<"native" | "remote">();
		});
	});

	describe("ActionType", () => {
		it("should accept only the documented engine action types", () => {
			expectTypeOf<ActionType>().toEqualTypeOf<
				"Bool" | "Direction1D" | "Direction2D" | "Direction3D" | "ViewportPosition"
			>();
		});

		it("should reject CFrame", () => {
			expectTypeOf<"CFrame">().not.toExtend<ActionType>();
		});
	});

	describe("shorthand options", () => {
		it("should reject the action type that the shorthand sets", () => {
			expectTypeOf<NonNullable<Parameters<typeof Entry.bool>[0]>>().not.toBeAny();
			expectTypeOf<NonNullable<Parameters<typeof Entry.bool>[0]>>().toEqualTypeOf<{
				readonly description?: string;
				readonly enabled?: boolean;
				readonly modifiers?: ReadonlyArray<Modifier>;
				readonly triggers?: ReadonlyArray<TypedTrigger>;
			}>();
		});
	});

	describe("action state", () => {
		type Actions = Record<"jump", ActionConfig<"Bool">> &
			Record<"throttle", ActionConfig<"Direction1D">>;

		it("should read each action by its name", () => {
			expectTypeOf<Parameters<Entry.ActionState<Actions>["getValue"]>>().toEqualTypeOf<
				[action: "jump" | "throttle"]
			>();
		});

		it("should give each action the value type of its action type", () => {
			expectTypeOf<Entry.ActionValue<Actions, "jump">>().toEqualTypeOf<boolean>();
			expectTypeOf<Entry.ActionValue<Actions, "throttle">>().toEqualTypeOf<number>();
			expectTypeOf<keyof Entry.ActionValueMap>().toEqualTypeOf<ActionType>();
		});

		it("should give a capture only the reads of its action type", () => {
			expectTypeOf<Entry.CaptureToken<Actions, "jump">>().toHaveProperty("pressed");
			expectTypeOf<Entry.CaptureToken<Actions, "jump">>().not.toHaveProperty("axis1d");
			expectTypeOf<Entry.CaptureToken<Actions, "throttle">>().toHaveProperty("axis1d");
			expectTypeOf<Entry.CaptureOptions["debugLabel"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<Entry.DebugCapture["traceback"]>().toEqualTypeOf<string>();
		});
	});
});
