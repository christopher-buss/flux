import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { InputHandle } from "./core-types";

describe("InputHandle", () => {
	it("should be a branded number type", () => {
		expectTypeOf<InputHandle>().toExtend<number>();
	});

	it("should not be assignable from plain number", () => {
		expectTypeOf<number>().not.toExtend<InputHandle>();
	});

	it("should keep its brand", () => {
		expectTypeOf<InputHandle>().not.toBeAny();
	});
});
