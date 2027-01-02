import { fromAny } from "@flux/test-utils";
import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { InputHandle } from "../core/core-types";
import { deadZone } from "./dead-zone";
import type { Modifier, ModifierContext, ModifierValue } from "./modifier-types";
import { negate } from "./negate";
import { scale } from "./scale";

describe("modifiers", () => {
	describe("deadZone", () => {
		it("should accept a number and return a Modifier", () => {
			expectTypeOf(deadZone).parameter(0).toEqualTypeOf<number>();
			expectTypeOf(deadZone).returns.toEqualTypeOf<Modifier>();
		});

		it("should reject non-number arguments", () => {
			expectTypeOf<string>().not.toExtend<Parameters<typeof deadZone>[0]>();
		});
	});

	describe("negate", () => {
		it("should accept no arguments and return a Modifier", () => {
			expectTypeOf(negate).toBeCallableWith();
			expectTypeOf(negate).returns.toEqualTypeOf<Modifier>();
		});
	});

	describe("scale", () => {
		it("should accept a number and return a Modifier", () => {
			expectTypeOf(scale).parameter(0).toEqualTypeOf<number>();
			expectTypeOf(scale).returns.toEqualTypeOf<Modifier>();
		});

		it("should reject non-number arguments", () => {
			expectTypeOf<string>().not.toExtend<Parameters<typeof scale>[0]>();
		});
	});

	describe("Modifier", () => {
		it("should have overloaded modify accepting number, Vector2, Vector3", () => {
			const modifier = deadZone(0.1);
			const context = {
				deltaTime: 0.016,
				handle: fromAny<InputHandle, number>(1),
			} satisfies ModifierContext;

			expectTypeOf(modifier.modify(0.5, context)).toBeNumber();
			expectTypeOf(modifier.modify(Vector2.zero, context)).toEqualTypeOf<Vector2>();
			expectTypeOf(modifier.modify(Vector3.zero, context)).toEqualTypeOf<Vector3>();
		});

		it("should reject boolean values", () => {
			const modifier = negate();
			const context = {
				deltaTime: 0.016,
				handle: fromAny<InputHandle, number>(1),
			} satisfies ModifierContext;

			// @ts-expect-error boolean is not a valid ModifierValue
			expectTypeOf(modifier.modify(true, context)).not.toBeAny();
		});
	});

	describe("ModifierContext", () => {
		it("should have deltaTime and handle fields", () => {
			expectTypeOf<ModifierContext>().toHaveProperty("deltaTime");
			expectTypeOf<ModifierContext>().toHaveProperty("handle");
		});

		it("should type deltaTime as number", () => {
			expectTypeOf<ModifierContext["deltaTime"]>().toEqualTypeOf<number>();
		});

		it("should type handle as InputHandle", () => {
			expectTypeOf<ModifierContext["handle"]>().toEqualTypeOf<InputHandle>();
		});
	});

	describe("ModifierValue", () => {
		it("should be a union of number, Vector2, and Vector3", () => {
			expectTypeOf<ModifierValue>().toEqualTypeOf<number | Vector2 | Vector3>();
		});
	});
});
