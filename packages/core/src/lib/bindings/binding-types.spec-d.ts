import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { ActionConfig } from "../actions/action-types";
import type {
	BindingForAction,
	BindingLike,
	BoolBindingConfig,
	Direction2dBindingConfig,
	TypedBindings,
} from "./binding-types";

describe("binding-types", () => {
	describe("BindingLike", () => {
		it("should accept KeyCode", () => {
			expectTypeOf<Enum.KeyCode>().toExtend<BindingLike>();
		});

		it("should reject UserInputType", () => {
			expectTypeOf<Enum.UserInputType>().not.toExtend<BindingLike>();
		});

		it("should accept Direction2dBindingConfig", () => {
			expectTypeOf<Direction2dBindingConfig>().toExtend<BindingLike>();
		});

		it("should accept BoolBindingConfig", () => {
			expectTypeOf<BoolBindingConfig>().toExtend<BindingLike>();
		});

		it("should reject plain string", () => {
			expectTypeOf<string>().not.toExtend<BindingLike>();
		});
	});

	describe("BindingForAction", () => {
		it("should resolve Bool to KeyCode | BoolBindingConfig", () => {
			expectTypeOf<BoolBindingConfig>().toExtend<BindingForAction<"Bool">>();
			expectTypeOf<Enum.KeyCode>().toExtend<BindingForAction<"Bool">>();
		});

		it("should resolve Direction2D to KeyCode | Direction2dBindingConfig", () => {
			expectTypeOf<Direction2dBindingConfig>().toExtend<BindingForAction<"Direction2D">>();
			expectTypeOf<Enum.KeyCode>().toExtend<BindingForAction<"Direction2D">>();
		});
	});

	describe("TypedBindings", () => {
		it("should give each action the bindings of its action type", () => {
			// oxlint-disable-next-line typescript/consistent-type-definitions -- an interface has no index signature
			type Actions = {
				readonly jump: ActionConfig<"Bool">;
				readonly move: ActionConfig<"Direction2D">;
			};

			expectTypeOf<TypedBindings<Actions>["jump"]>().toEqualTypeOf<
				ReadonlyArray<BindingForAction<"Bool">> | undefined
			>();
			expectTypeOf<TypedBindings<Actions>["move"]>().toEqualTypeOf<
				ReadonlyArray<BindingForAction<"Direction2D">> | undefined
			>();
		});
	});
});
