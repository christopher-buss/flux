import type { Modifier } from "./modifier-types";
import { scale } from "./scale";

/**
 * Creates a modifier that negates the input value.
 *
 * @returns A modifier that multiplies the value by -1.
 */
export function negate(): Modifier {
	return scale(-1);
}
