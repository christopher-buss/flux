import type { BindingConfigKey, BindingLike } from "./binding-types";

/** Every input platform, in the order that flux lists bindings. */
export const INPUT_PLATFORMS: readonly ["keyboard", "gamepad", "touch"] = [
	"keyboard",
	"gamepad",
	"touch",
];

/** The input platform a binding targets. */
export type InputPlatform = (typeof INPUT_PLATFORMS)[number];

const GAMEPAD_KEYCODES: ReadonlySet<EnumItem> = new Set<EnumItem>([
	Enum.KeyCode.ButtonA,
	Enum.KeyCode.ButtonB,
	Enum.KeyCode.ButtonL1,
	Enum.KeyCode.ButtonL2,
	Enum.KeyCode.ButtonL3,
	Enum.KeyCode.ButtonR1,
	Enum.KeyCode.ButtonR2,
	Enum.KeyCode.ButtonR3,
	Enum.KeyCode.ButtonSelect,
	Enum.KeyCode.ButtonStart,
	Enum.KeyCode.ButtonX,
	Enum.KeyCode.ButtonY,
	Enum.KeyCode.DPadDown,
	Enum.KeyCode.DPadLeft,
	Enum.KeyCode.DPadRight,
	Enum.KeyCode.DPadUp,
	Enum.KeyCode.Thumbstick1,
	Enum.KeyCode.Thumbstick1Down,
	Enum.KeyCode.Thumbstick1Left,
	Enum.KeyCode.Thumbstick1Right,
	Enum.KeyCode.Thumbstick1Up,
	Enum.KeyCode.Thumbstick2,
	Enum.KeyCode.Thumbstick2Down,
	Enum.KeyCode.Thumbstick2Left,
	Enum.KeyCode.Thumbstick2Right,
	Enum.KeyCode.Thumbstick2Up,
]);

const TOUCH_KEYCODES: ReadonlySet<EnumItem> = new Set<EnumItem>([
	Enum.KeyCode.TouchDelta,
	Enum.KeyCode.TouchPinch,
	Enum.KeyCode.TouchPosition,
]);

const KEYCODE_KEYS = [
	"up",
	"down",
	"left",
	"right",
	"forward",
	"backward",
	"keyCode",
	"primaryModifier",
	"secondaryModifier",
] as const;

type SourceKey = "pointerIndex" | "uiButton" | (typeof KEYCODE_KEYS)[number];

type TuningKey =
	| "clampMagnitudeToOne"
	| "pressedThreshold"
	| "releasedThreshold"
	| "responseCurve"
	| "scale"
	| "vector2Scale"
	| "vector3Scale";

type BindingFields = {
	readonly [K in BindingConfigKey]?: K extends SourceKey | TuningKey ? unknown : never;
};

/**
 * Narrows an unknown value to an {@link InputPlatform}, such as a value from a
 * deserialized save.
 *
 * @param value - The value to test.
 * @returns `true` when the value names an input platform.
 * @example
 *
 * ```ts
 * isInputPlatform("gamepad"); // → true
 * isInputPlatform("jump"); // → false
 * ```
 */
export function isInputPlatform(value: unknown): value is InputPlatform {
	for (const platform of INPUT_PLATFORMS) {
		if (value === platform) {
			return true;
		}
	}

	return false;
}

/**
 * Determines which input platform a binding targets.
 *
 * A `KeyCode` in a config decides its platform. A config with a `pointerIndex`
 * or a `uiButton` and no `KeyCode` is touch. It never throws, so a settings
 * screen can classify every binding that it holds.
 *
 * @param binding - A raw `KeyCode` or binding config object.
 * @returns The input platform. A config with no input source reports
 *   `"keyboard"`.
 * @example
 *
 * ```ts
 * classifyBinding(Enum.KeyCode.Space); // → "keyboard"
 * classifyBinding(Enum.KeyCode.ButtonA); // → "gamepad"
 * classifyBinding(Enum.KeyCode.TouchPosition); // → "touch"
 * classifyBinding({ pointerIndex: 1 }); // → "touch"
 * ```
 */
export function classifyBinding(binding: BindingLike): InputPlatform {
	return findPlatform(binding) ?? "keyboard";
}

export function filterBindingsByPlatform(
	bindings: ReadonlyArray<BindingLike>,
	platform: InputPlatform,
): ReadonlyArray<BindingLike> {
	return bindings.filter((binding) => classifyBinding(binding) === platform);
}

export function hasInputSource(binding: BindingLike): boolean {
	return findPlatform(binding) !== undefined;
}

function classifyKeyCode(keyCode: EnumItem): InputPlatform {
	if (TOUCH_KEYCODES.has(keyCode)) {
		return "touch";
	}

	return GAMEPAD_KEYCODES.has(keyCode) ? "gamepad" : "keyboard";
}

function findPlatform(binding: BindingLike): InputPlatform | undefined {
	if (typeIs(binding, "EnumItem")) {
		return classifyKeyCode(binding);
	}

	const config: BindingFields = binding;

	for (const key of KEYCODE_KEYS) {
		const keyCode = config[key];
		if (typeIs(keyCode, "EnumItem") && keyCode.EnumType === Enum.KeyCode) {
			return classifyKeyCode(keyCode);
		}
	}

	return config.pointerIndex !== undefined || config.uiButton !== undefined ? "touch" : undefined;
}
