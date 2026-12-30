import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { ActionConfig } from "../actions/action-types";
import type { BindingState, PlatformBindings, RebindPlatform } from "./binding-overrides";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;

describe("binding-overrides", () => {
	describe("BindingState", () => {
		it("should be a partial record of action names to per-platform buckets", () => {
			expectTypeOf<BindingState<Actions>>().toEqualTypeOf<
				Partial<Record<"jump" | "move", PlatformBindings>>
			>();
		});

		it("should allow partial binding maps", () => {
			expectTypeOf<{ jump: { keyboard: [Enum.KeyCode] } }>().toExtend<
				BindingState<Actions>
			>();
		});

		it("should default to string keys without type parameter", () => {
			expectTypeOf<BindingState>().toEqualTypeOf<Partial<Record<string, PlatformBindings>>>();
		});
	});

	describe("RebindPlatform", () => {
		it("should reject touch", () => {
			expectTypeOf<RebindPlatform>().toEqualTypeOf<"gamepad" | "keyboard">();
		});
	});
});
