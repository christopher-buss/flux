import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import {
	bool,
	defineActions,
	direction1d,
	direction2d,
	direction3d,
	position2d,
} from "../../actions/define";
import type { InternalActionState, UpdateActionOptions } from "./action-state";
import { createActionState } from "./action-state";
import type { ActionState, CaptureToken, DebugCapture } from "./action-state-types";

const actions = defineActions({
	aim: position2d(),
	fly: direction3d(),
	jump: bool(),
	move: direction2d(),
	throttle: direction1d(),
});

describe("action-state", () => {
	describe("createActionState", () => {
		it("should return a tuple of [ActionState, InternalActionState]", () => {
			const result = createActionState(actions);
			expectTypeOf(result).toEqualTypeOf<
				[ActionState<typeof actions>, InternalActionState]
			>();
		});

		it("should return typed ActionState as the first element", () => {
			const [publicState] = createActionState(actions);
			expectTypeOf(publicState).toEqualTypeOf<ActionState<typeof actions>>();
		});

		it("should return InternalActionState as the second element", () => {
			const [, internalState] = createActionState(actions);
			expectTypeOf(internalState).toEqualTypeOf<InternalActionState>();
		});
	});

	describe("capture", () => {
		type JumpToken = CaptureToken<typeof actions, "jump">;
		type MoveToken = CaptureToken<typeof actions, "move">;
		type ThrottleToken = CaptureToken<typeof actions, "throttle">;

		it("should return a token typed by the captured action", () => {
			const [state] = createActionState(actions);
			expectTypeOf(state.capture("jump")).toEqualTypeOf<JumpToken>();
		});

		it("should expose Bool reads on a Bool token", () => {
			expectTypeOf<JumpToken["pressed"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<JumpToken["justPressed"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<JumpToken["justReleased"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<JumpToken["getValue"]>().toEqualTypeOf<() => boolean>();
		});

		it("should reject axis reads on a Bool token", () => {
			expectTypeOf<JumpToken>().not.toHaveProperty("axis1d");
			expectTypeOf<JumpToken>().not.toHaveProperty("axis3d");
			expectTypeOf<JumpToken>().not.toHaveProperty("axisBecameActive");
			expectTypeOf<JumpToken>().not.toHaveProperty("axisBecameInactive");
			expectTypeOf<JumpToken>().not.toHaveProperty("direction2d");
			expectTypeOf<JumpToken>().not.toHaveProperty("position2d");
		});

		it("should expose axis reads on a Direction2D token", () => {
			expectTypeOf<MoveToken["direction2d"]>().toEqualTypeOf<() => Vector2>();
			expectTypeOf<MoveToken["axisBecameActive"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<MoveToken["axisBecameInactive"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<MoveToken["getValue"]>().toEqualTypeOf<() => Vector2>();
		});

		it("should reject Bool reads on a Direction2D token", () => {
			expectTypeOf<MoveToken>().not.toHaveProperty("pressed");
			expectTypeOf<MoveToken>().not.toHaveProperty("justPressed");
			expectTypeOf<MoveToken>().not.toHaveProperty("justReleased");
		});

		it("should expose axis1d on a Direction1D token", () => {
			expectTypeOf<ThrottleToken["axis1d"]>().toEqualTypeOf<() => number>();
		});

		it("should expose claim and release on every token", () => {
			expectTypeOf<JumpToken["claim"]>().toEqualTypeOf<() => boolean>();
			expectTypeOf<JumpToken["release"]>().toEqualTypeOf<() => void>();
		});

		it("should expose no raw reads on the token", () => {
			expectTypeOf<JumpToken>().not.toHaveProperty("rawPressed");
			expectTypeOf<JumpToken>().not.toHaveProperty("rawJustPressed");
		});

		it("should expose no introspection members on the token", () => {
			expectTypeOf<JumpToken>().not.toHaveProperty("isActive");
			expectTypeOf<JumpToken>().not.toHaveProperty("isCaptured");
			expectTypeOf<JumpToken>().not.toHaveProperty("isClaimed");
			expectTypeOf<JumpToken>().not.toHaveProperty("isEnabled");
			expectTypeOf<JumpToken>().not.toHaveProperty("isAvailable");
		});

		it("should accept an options bag", () => {
			expectTypeOf<ActionState<typeof actions>["capture"]>().toBeCallableWith("jump", {});
		});

		it("should accept a debugLabel in the options bag", () => {
			expectTypeOf<ActionState<typeof actions>["capture"]>().toBeCallableWith("jump", {
				debugLabel: "pause-menu",
			});
		});
	});

	describe("debugCaptures", () => {
		it("should accept any action name and return a readonly stack", () => {
			expectTypeOf<ActionState<typeof actions>["debugCaptures"]>().toBeCallableWith("jump");
			expectTypeOf<ActionState<typeof actions>["debugCaptures"]>().toBeCallableWith("move");
			expectTypeOf<ActionState<typeof actions>["debugCaptures"]>().returns.toEqualTypeOf<
				ReadonlyArray<DebugCapture>
			>();
		});

		it("should carry an optional label and a required traceback per entry", () => {
			expectTypeOf<DebugCapture["label"]>().toEqualTypeOf<string | undefined>();
			expectTypeOf<DebugCapture["traceback"]>().toEqualTypeOf<string>();
		});

		it("should expose no public isCaptured on the state", () => {
			expectTypeOf<ActionState<typeof actions>>().not.toHaveProperty("isCaptured");
		});
	});

	describe("InternalActionState", () => {
		it("should have endFrame method returning void", () => {
			expectTypeOf<InternalActionState["endFrame"]>().toEqualTypeOf<() => void>();
		});

		it("should have setEnabled accepting string and boolean", () => {
			expectTypeOf<InternalActionState["setEnabled"]>().toBeCallableWith("jump", true);
		});

		it("should have updateAction accepting UpdateActionOptions", () => {
			const options = {
				action: "jump",
				deltaTime: 0.016,
				triggerState: "triggered",
				value: true,
			} satisfies UpdateActionOptions;
			expectTypeOf<InternalActionState["updateAction"]>().toBeCallableWith(options);
		});
	});

	describe("UpdateActionOptions", () => {
		it("should have required fields with correct types", () => {
			expectTypeOf<UpdateActionOptions>().toHaveProperty("action");
			expectTypeOf<UpdateActionOptions>().toHaveProperty("deltaTime");
			expectTypeOf<UpdateActionOptions>().toHaveProperty("triggerState");
			expectTypeOf<UpdateActionOptions>().toHaveProperty("value");
		});

		it("should constrain triggerState to TriggerState", () => {
			expectTypeOf<UpdateActionOptions["triggerState"]>().toEqualTypeOf<
				"canceled" | "none" | "ongoing" | "triggered"
			>();
		});
	});

	describe("ActionState type-constrained queries", () => {
		it("should constrain pressed/justPressed/justReleased to BoolActions", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["pressed"]>().toBeCallableWith("jump");
			expectTypeOf<State["justPressed"]>().toBeCallableWith("jump");
			expectTypeOf<State["justReleased"]>().toBeCallableWith("jump");
		});

		it("should constrain direction2d to Direction2dActions", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["direction2d"]>().toBeCallableWith("move");
			expectTypeOf<State["direction2d"]>().returns.toEqualTypeOf<Vector2>();
		});

		it("should constrain axis1d to Direction1dActions", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["axis1d"]>().toBeCallableWith("throttle");
			expectTypeOf<State["axis1d"]>().returns.toEqualTypeOf<number>();
		});

		it("should constrain axis3d to Direction3dActions", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["axis3d"]>().toBeCallableWith("fly");
			expectTypeOf<State["axis3d"]>().returns.toEqualTypeOf<Vector3>();
		});

		it("should constrain position2d to ViewportPositionActions", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["position2d"]>().toBeCallableWith("aim");
			expectTypeOf<State["position2d"]>().returns.toEqualTypeOf<Vector2>();
		});
	});

	describe("ActionState generic queries", () => {
		it("should allow any action for triggered/canceled/ongoing", () => {
			type State = ActionState<typeof actions>;
			expectTypeOf<State["triggered"]>().toBeCallableWith("jump");
			expectTypeOf<State["triggered"]>().toBeCallableWith("move");
			expectTypeOf<State["canceled"]>().toBeCallableWith("throttle");
			expectTypeOf<State["ongoing"]>().toBeCallableWith("fly");
		});

		it("should return typed value from getValue", () => {
			const [state] = createActionState(actions);
			expectTypeOf(state.getValue("jump")).toEqualTypeOf<boolean>();
			expectTypeOf(state.getValue("move")).toEqualTypeOf<Vector2>();
			expectTypeOf(state.getValue("throttle")).toEqualTypeOf<number>();
			expectTypeOf(state.getValue("fly")).toEqualTypeOf<Vector3>();
			expectTypeOf(state.getValue("aim")).toEqualTypeOf<Vector2>();
		});

		it("should default to string for AllActions methods", () => {
			type Default = ActionState;
			expectTypeOf<Default["triggered"]>().toBeCallableWith("anything");
		});
	});
});
