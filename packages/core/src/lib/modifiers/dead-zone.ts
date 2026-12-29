import { createModifier } from "./create-modifier";
import type { Modifier, ModifierValue } from "./modifier-types";

/**
 * Creates a dead zone modifier that zeroes input below a threshold and
 * rescales above it.
 *
 * @param threshold - Magnitude below which input is zeroed. Output is rescaled so there is
 *   no jump discontinuity at the boundary.
 * @returns A modifier that applies the dead zone.
 */
export function deadZone(threshold: number): Modifier {
	assert(
		threshold > 0 && threshold < 1,
		`deadZone threshold must be in (0, 1), got ${threshold}`,
	);

	return createModifier((value): ModifierValue => {
		if (typeIs(value, "number")) {
			const magnitude = math.abs(value);
			if (magnitude < threshold) {
				return 0;
			}

			return (math.sign(value) * (magnitude - threshold)) / (1 - threshold);
		}

		const { Magnitude: magnitude } = value;
		if (typeIs(value, "Vector2")) {
			if (magnitude < threshold) {
				return Vector2.zero;
			}

			return value.Unit.mul((magnitude - threshold) / (1 - threshold));
		}

		if (magnitude < threshold) {
			return Vector3.zero;
		}

		return value.Unit.mul((magnitude - threshold) / (1 - threshold));
	});
}
