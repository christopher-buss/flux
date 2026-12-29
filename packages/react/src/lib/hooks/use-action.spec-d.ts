import { fromAny } from "@flux/test-utils";
import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, ActionState, InputHandle } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";

import type { FluxUseAction } from "./use-action";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type State = ActionState<Actions>;

const useAction = fromAny<FluxUseAction<Actions>, unknown>({});
const handle = fromAny<InputHandle, number>(0);

describe("FluxUseAction", () => {
	it("should return the type of the selected value", () => {
		expectTypeOf(useAction((state) => state.pressed("jump"))).toEqualTypeOf<boolean>();
		expectTypeOf(useAction((state) => state.direction2d("move"))).toEqualTypeOf<Vector2>();
		expectTypeOf(useAction((state) => state)).toEqualTypeOf<State>();
	});

	it("should return the type of the selected value with an explicit handle", () => {
		expectTypeOf(useAction(handle, (state) => state.pressed("jump"))).toEqualTypeOf<boolean>();
		expectTypeOf(
			useAction(handle, (state) => state.direction2d("move")),
		).toEqualTypeOf<Vector2>();
	});

	it("should give the selector the typed state", () => {
		expectTypeOf<State["pressed"]>().parameter(0).toEqualTypeOf<"jump">();
		expectTypeOf<State["direction2d"]>().parameter(0).toEqualTypeOf<"move">();
	});

	it("should reject a handle of another type or without a selector", () => {
		type Arguments = Parameters<typeof useAction>;

		expectTypeOf<InputHandle>().toExtend<Arguments[0]>();
		expectTypeOf<string>().not.toExtend<Arguments[0]>();
		expectTypeOf<number>().not.toExtend<Arguments[0]>();
		expectTypeOf<[InputHandle]>().not.toExtend<Arguments>();
	});
});
