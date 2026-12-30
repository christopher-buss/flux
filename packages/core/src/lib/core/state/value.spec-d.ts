import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { ActionConfig } from "../../actions/action-types";
import type { ActionValue, ActionValueMap } from "./value";

interface Actions extends Record<string, ActionConfig> {
	readonly aim: ActionConfig<"ViewportPosition">;
	readonly fly: ActionConfig<"Direction3D">;
	readonly jump: ActionConfig<"Bool">;
	readonly move: ActionConfig<"Direction2D">;
	readonly throttle: ActionConfig<"Direction1D">;
}

describe("value", () => {
	describe("ActionValue", () => {
		it("should resolve Bool to boolean", () => {
			expectTypeOf<ActionValue<Actions, "jump">>().toEqualTypeOf<boolean>();
		});

		it("should resolve Direction2D to Vector2", () => {
			expectTypeOf<ActionValue<Actions, "move">>().toEqualTypeOf<Vector2>();
		});

		it("should resolve Direction1D to number", () => {
			expectTypeOf<ActionValue<Actions, "throttle">>().toEqualTypeOf<number>();
		});

		it("should resolve Direction3D to Vector3", () => {
			expectTypeOf<ActionValue<Actions, "fly">>().toEqualTypeOf<Vector3>();
		});

		it("should resolve ViewportPosition to Vector2", () => {
			expectTypeOf<ActionValue<Actions, "aim">>().toEqualTypeOf<Vector2>();
		});
	});

	describe("ActionValueMap", () => {
		it("should map each ActionType to its runtime type", () => {
			expectTypeOf<ActionValueMap["Bool"]>().toEqualTypeOf<boolean>();
			expectTypeOf<ActionValueMap["Direction1D"]>().toEqualTypeOf<number>();
			expectTypeOf<ActionValueMap["Direction2D"]>().toEqualTypeOf<Vector2>();
			expectTypeOf<ActionValueMap["Direction3D"]>().toEqualTypeOf<Vector3>();
			expectTypeOf<ActionValueMap["ViewportPosition"]>().toEqualTypeOf<Vector2>();
		});
	});
});
