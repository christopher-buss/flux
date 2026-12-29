import { fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { InputHandle } from "../core/core-types";
import { createModifier } from "./create-modifier";
import type { ModifierContext, ModifierValue } from "./modifier-types";

describe("createModifier", () => {
	const context = {
		deltaTime: 0.016,
		handle: fromAny<InputHandle, number>(1),
	} satisfies ModifierContext;

	it("should give the value and the context to the transform", () => {
		expect.assertions(2);

		const [transform, transformFunc] = jest.fn<ModifierValue, [ModifierValue, ModifierContext]>(
			() => 7,
		);

		expect(createModifier(transformFunc).modify(5, context)).toBe(7);
		expect(transform).toHaveBeenCalledWith(5, context);
	});
});
