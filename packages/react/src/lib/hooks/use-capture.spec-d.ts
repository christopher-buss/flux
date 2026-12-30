import { fromAny } from "@flux/test-utils";
import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, CaptureToken, InputHandle } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";

import type {
	CaptureTokenLike,
	FluxUseCapture,
	FluxUseCaptureAction,
	UseCaptureOptions,
} from "./use-capture";

type Actions = Record<"jump", ActionConfig<"Bool">> &
	Record<"look", ActionConfig<"ViewportPosition">> &
	Record<"move", ActionConfig<"Direction2D">>;
type ActionName = "jump" | "look" | "move";
type JumpToken = CaptureToken<Actions, "jump">;
type LookToken = CaptureToken<Actions, "look">;
type MoveToken = CaptureToken<Actions, "move">;

const useCapture = fromAny<FluxUseCapture<Actions>, unknown>({});
const useCaptureAction = fromAny<FluxUseCaptureAction, unknown>({});
const handle = fromAny<InputHandle, number>(0);

describe("use-capture", () => {
	describe("FluxUseCapture", () => {
		it("should return a token narrowed to the captured action", () => {
			expectTypeOf(useCapture("jump")).toEqualTypeOf<JumpToken>();
			expectTypeOf(useCapture("move")).toEqualTypeOf<MoveToken>();
			expectTypeOf(useCapture("look")).toEqualTypeOf<LookToken>();
		});

		it("should return the same narrowed token with an explicit handle", () => {
			expectTypeOf(useCapture({ action: "jump", handle })).toEqualTypeOf<JumpToken>();
			expectTypeOf(useCapture({ action: "move", handle })).toEqualTypeOf<MoveToken>();
		});

		it("should accept the options with and without a handle", () => {
			const options = { debugLabel: "pause-menu", enabled: false };

			expectTypeOf(useCapture("jump", options)).toEqualTypeOf<JumpToken>();
			expectTypeOf(
				useCapture({ action: "jump", ...options, handle }),
			).toEqualTypeOf<JumpToken>();
		});

		it("should expose the reads of the captured action's kind", () => {
			expectTypeOf(useCapture("jump").pressed()).toEqualTypeOf<boolean>();
			expectTypeOf(useCapture("jump").getValue()).toEqualTypeOf<boolean>();
			expectTypeOf(useCapture("move").direction2d()).toEqualTypeOf<Vector2>();
			expectTypeOf(useCapture("look").position2d()).toEqualTypeOf<Vector2>();
		});

		it("should not expose the reads of another kind, raw reads or the holder", () => {
			expectTypeOf<JumpToken>().not.toHaveProperty("direction2d");
			expectTypeOf<MoveToken>().not.toHaveProperty("pressed");
			expectTypeOf<JumpToken>().not.toHaveProperty("rawPressed");
			expectTypeOf<JumpToken>().not.toHaveProperty("rawJustPressed");
			expectTypeOf<JumpToken>().not.toHaveProperty("isCaptured");
		});

		it("should take a known action and options, with or without a handle", () => {
			expectTypeOf<FluxUseCapture<Actions>>().parameters.toEqualTypeOf<
				| [
						action: ActionName,
						options?:
							| Pick<UseCaptureOptions<Actions, ActionName>, "debugLabel" | "enabled">
							| undefined,
				  ]
				| [options: UseCaptureOptions<Actions, ActionName>]
			>();
		});
	});

	describe("UseCaptureOptions", () => {
		it("should carry exactly the documented options", () => {
			expectTypeOf<UseCaptureOptions<Actions, "jump">>().toEqualTypeOf<{
				readonly action: "jump";
				readonly debugLabel?: string;
				readonly enabled?: boolean;
				readonly handle?: InputHandle;
			}>();
		});
	});

	describe("FluxUseCaptureAction", () => {
		it("should return the type of the selected value", () => {
			expectTypeOf(
				useCaptureAction(useCapture("jump"), (token) => token.pressed()),
			).toEqualTypeOf<boolean>();
			expectTypeOf(
				useCaptureAction(useCapture("jump"), (token) => token.currentDuration()),
			).toEqualTypeOf<number>();
			expectTypeOf(
				useCaptureAction(useCapture("move"), (token) => token.direction2d()),
			).toEqualTypeOf<Vector2>();
		});

		it("should narrow the selector argument to the token's kind", () => {
			expectTypeOf(
				useCaptureAction(useCapture("jump"), (token) => token),
			).toEqualTypeOf<JumpToken>();
		});

		it("should reject a value that is not a capture token and a missing selector", () => {
			expectTypeOf<JumpToken>().toExtend<CaptureTokenLike>();
			expectTypeOf<{ pressed: boolean }>().not.toExtend<CaptureTokenLike>();
			expectTypeOf<[JumpToken]>().not.toExtend<Parameters<FluxUseCaptureAction>>();
		});
	});
});
