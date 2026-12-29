import type { ActionMap, ActionType, AllActions } from "../../actions/action-types";

/**
 * Maps each ActionType to its runtime value type.
 */
export type ActionValueMap = {
	[K in ActionType]: K extends "Bool"
		? boolean
		: K extends "Direction1D"
			? number
			: K extends "Direction2D" | "ViewportPosition"
				? Vector2
				: K extends "Direction3D"
					? Vector3
					: never;
};

/**
 * Resolves the runtime value type for a specific action in an action map.
 * @template Actions - The action map containing the action.
 * @template A - The action name to resolve.
 */
export type ActionValue<
	Actions extends ActionMap,
	A extends AllActions<Actions>,
> = ActionValueMap[Actions[A]["type"]];

export type ActionValueType = boolean | number | Vector2 | Vector3;

const NEUTRAL_VALUES = {
	Bool: false,
	Direction1D: 0,
	Direction2D: Vector2.zero,
	Direction3D: Vector3.zero,
	ViewportPosition: Vector2.zero,
} satisfies { [K in ActionType]: ActionValueMap[K] };

const IDLE_VIEWPORT_POSITION = new Vector2(-1, -1);

const VALUE_TYPES = {
	Bool: "boolean",
	Direction1D: "number",
	Direction2D: "Vector2",
	Direction3D: "Vector3",
	ViewportPosition: "Vector2",
} satisfies Record<ActionType, keyof CheckableTypes>;

export function isValueOfKind(kind: ActionType, value: unknown): value is ActionValueType {
	return typeIs(value, VALUE_TYPES[kind]);
}

export function getNeutralValue<K extends ActionType>(kind: K): ActionValueMap[K] {
	return NEUTRAL_VALUES[kind];
}

export function neutralizeIdlePosition(kind: ActionType, value: ActionValueType): ActionValueType {
	return kind === "ViewportPosition" && value === IDLE_VIEWPORT_POSITION
		? getNeutralValue(kind)
		: value;
}

export function getMagnitude(value: ActionValueType): number {
	if (typeIs(value, "boolean")) {
		return value ? 1 : 0;
	}

	if (typeIs(value, "number")) {
		return math.abs(value);
	}

	return value.Magnitude;
}
