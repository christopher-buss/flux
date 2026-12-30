import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, BindingLike, InputHandle, InputPlatform } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";

import type { FluxUseBindings, UseBindingsOptions } from "./use-bindings";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type ActionName = "jump" | "move";

describe("FluxUseBindings", () => {
	it("should take a known action and a platform, with or without a handle", () => {
		expectTypeOf<FluxUseBindings<Actions>>().parameters.toEqualTypeOf<
			| [action: ActionName, platform?: InputPlatform | undefined]
			| [options: UseBindingsOptions<Actions>]
		>();
	});

	it("should reject an unknown action and an unknown platform", () => {
		expectTypeOf<{ action: "jump"; platform: "touch" }>().toExtend<
			UseBindingsOptions<Actions>
		>();
		expectTypeOf<{ action: "fly" }>().not.toExtend<UseBindingsOptions<Actions>>();
		expectTypeOf<{ action: "jump"; platform: "console" }>().not.toExtend<
			UseBindingsOptions<Actions>
		>();
	});

	it("should take the handle of the source, and not another number", () => {
		expectTypeOf<{ action: "jump"; handle: InputHandle }>().toExtend<
			UseBindingsOptions<Actions>
		>();
		expectTypeOf<{ action: "jump"; handle: number }>().not.toExtend<
			UseBindingsOptions<Actions>
		>();
	});

	it("should return the bindings of the action", () => {
		expectTypeOf<FluxUseBindings<Actions>>().returns.toEqualTypeOf<
			ReadonlyArray<BindingLike>
		>();
	});
});
