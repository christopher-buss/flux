import type { Modifier, ModifierContext, ModifierValue } from "./modifier-types";

export function createModifier(
	transform: (value: ModifierValue, context: ModifierContext) => ModifierValue,
): Modifier {
	function modify(this: Modifier, value: number, context: ModifierContext): number;
	function modify(this: Modifier, value: Vector2, context: ModifierContext): Vector2;
	function modify(this: Modifier, value: Vector3, context: ModifierContext): Vector3;
	function modify(this: Modifier, value: ModifierValue, context: ModifierContext): ModifierValue;
	function modify(this: Modifier, value: ModifierValue, context: ModifierContext): ModifierValue {
		return transform(value, context);
	}

	return { modify };
}
