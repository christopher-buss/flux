import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { BindingConfigKey, BindingLike } from "./binding-types";
import type { InputPlatform } from "./classify";
import { classifyBinding, filterBindingsByPlatform } from "./classify";

describe("classify", () => {
	describe("classifyBinding", () => {
		it("should accept Enum.KeyCode", () => {
			expectTypeOf(classifyBinding).toBeCallableWith(Enum.KeyCode.Space);
		});

		it("should accept BindingConfig", () => {
			expectTypeOf(classifyBinding).toBeCallableWith({});
		});

		it("should return InputPlatform", () => {
			expectTypeOf(classifyBinding).returns.toEqualTypeOf<InputPlatform>();
		});

		it("should have exactly three platform members", () => {
			expectTypeOf<InputPlatform>().toEqualTypeOf<"gamepad" | "keyboard" | "touch">();
		});
	});

	describe("BindingConfigKey", () => {
		it("should be a closed set of names", () => {
			expectTypeOf<BindingConfigKey>().not.toBeAny();
			expectTypeOf<string>().not.toExtend<BindingConfigKey>();
		});
	});

	describe("filterBindingsByPlatform", () => {
		it("should accept ReadonlyArray<BindingLike> and InputPlatform", () => {
			expectTypeOf(filterBindingsByPlatform).toBeCallableWith(
				[] as ReadonlyArray<BindingLike>,
				"keyboard",
			);
		});

		it("should return ReadonlyArray<BindingLike>", () => {
			expectTypeOf(filterBindingsByPlatform).returns.toEqualTypeOf<
				ReadonlyArray<BindingLike>
			>();
		});
	});
});
