import { describe, expect, it } from "@rbxts/jest-globals";

import { getMagnitude, getNeutralValue, isValueOfKind, neutralizeIdlePosition } from "./value";

describe("value", () => {
	describe("getNeutralValue", () => {
		it("should give the resting value of each action type", () => {
			expect.assertions(5);

			expect(getNeutralValue("Bool")).toBeFalse();
			expect(getNeutralValue("Direction1D")).toBe(0);
			expect(getNeutralValue("Direction2D")).toStrictEqual(new Vector2(0, 0));
			expect(getNeutralValue("Direction3D")).toStrictEqual(new Vector3(0, 0, 0));
			expect(getNeutralValue("ViewportPosition")).toStrictEqual(new Vector2(0, 0));
		});
	});

	describe("isValueOfKind", () => {
		it("should accept only the value type of each action type", () => {
			expect.assertions(5);

			const values = [true, 1, new Vector2(1, 0), new Vector3(1, 0, 0)];

			expect(values.map((value) => isValueOfKind("Bool", value))).toStrictEqual([
				true,
				false,
				false,
				false,
			]);
			expect(values.map((value) => isValueOfKind("Direction1D", value))).toStrictEqual([
				false,
				true,
				false,
				false,
			]);
			expect(values.map((value) => isValueOfKind("Direction2D", value))).toStrictEqual([
				false,
				false,
				true,
				false,
			]);
			expect(values.map((value) => isValueOfKind("Direction3D", value))).toStrictEqual([
				false,
				false,
				false,
				true,
			]);
			expect(values.map((value) => isValueOfKind("ViewportPosition", value))).toStrictEqual([
				false,
				false,
				true,
				false,
			]);
		});
	});

	describe("neutralizeIdlePosition", () => {
		it("should give the neutral value for a viewport position with no pointer", () => {
			expect.assertions(1);

			expect(neutralizeIdlePosition("ViewportPosition", new Vector2(-1, -1))).toStrictEqual(
				Vector2.zero,
			);
		});

		it.each([new Vector2(0, 50), new Vector2(50, 0), new Vector2(-1, 50), new Vector2(50, -1)])(
			"should keep the position %s",
			(position) => {
				expect.assertions(1);

				expect(neutralizeIdlePosition("ViewportPosition", position)).toStrictEqual(
					position,
				);
			},
		);

		it("should keep a direction with the same coordinates", () => {
			expect.assertions(1);

			const direction = new Vector2(-1, -1);

			expect(neutralizeIdlePosition("Direction2D", direction)).toStrictEqual(direction);
		});
	});

	describe("getMagnitude", () => {
		it("should return 1 for true and 0 for false", () => {
			expect.assertions(2);

			expect(getMagnitude(true)).toBe(1);
			expect(getMagnitude(false)).toBe(0);
		});

		it("should return absolute value for numbers", () => {
			expect.assertions(2);

			expect(getMagnitude(-0.5)).toBeCloseTo(0.5);
			expect(getMagnitude(0.75)).toBeCloseTo(0.75);
		});

		it("should return the length of a vector", () => {
			expect.assertions(2);

			expect(getMagnitude(new Vector2(3, 4))).toBe(5);
			expect(getMagnitude(new Vector3(2, 3, 6))).toBe(7);
		});
	});
});
