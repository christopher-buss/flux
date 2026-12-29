import type { BindingConfig, BindingConfigKey, BindingLike } from "../../bindings/binding-types";
import { hasInputSource } from "../../bindings/classify";

interface ConfigField {
	readonly expected: "boolean" | "GuiButton" | "KeyCode" | "number" | "Vector2" | "Vector3";
	readonly property: WritablePropertyNames<InputBinding>;
}

type BindingValue = BindingConfig | boolean | EnumItem | Instance | number | Vector2 | Vector3;

const CONFIG_FIELDS = {
	backward: { expected: "KeyCode", property: "Backward" },
	clampMagnitudeToOne: { expected: "boolean", property: "ClampMagnitudeToOne" },
	down: { expected: "KeyCode", property: "Down" },
	forward: { expected: "KeyCode", property: "Forward" },
	keyCode: { expected: "KeyCode", property: "KeyCode" },
	left: { expected: "KeyCode", property: "Left" },
	pointerIndex: { expected: "number", property: "PointerIndex" },
	pressedThreshold: { expected: "number", property: "PressedThreshold" },
	primaryModifier: { expected: "KeyCode", property: "PrimaryModifier" },
	releasedThreshold: { expected: "number", property: "ReleasedThreshold" },
	responseCurve: { expected: "number", property: "ResponseCurve" },
	right: { expected: "KeyCode", property: "Right" },
	scale: { expected: "number", property: "Scale" },
	secondaryModifier: { expected: "KeyCode", property: "SecondaryModifier" },
	uiButton: { expected: "GuiButton", property: "UIButton" },
	up: { expected: "KeyCode", property: "Up" },
	vector2Scale: { expected: "Vector2", property: "Vector2Scale" },
	vector3Scale: { expected: "Vector3", property: "Vector3Scale" },
} as const satisfies Record<BindingConfigKey, ConfigField>;

export function assertValidBindings(
	bindings: ReadonlyArray<BindingLike>,
	actionName: string,
): void {
	for (const binding of bindings) {
		assertValidBinding(binding, actionName);
	}
}

export function setInputBindings(
	inputAction: InputAction,
	bindings: ReadonlyArray<BindingLike>,
): void {
	inputAction.ClearAllChildren();
	for (const binding of bindings) {
		createInputBinding(binding, inputAction);
	}
}

function isUserInputType(binding: BindingConfig | EnumItem): boolean {
	return typeIs(binding, "EnumItem") && binding.EnumType === Enum.UserInputType;
}

function isBindingConfig(binding: BindingLike): binding is BindingConfig {
	return typeIs(binding, "table");
}

function getValueType(value: BindingValue): string {
	if (typeIs(value, "EnumItem") && value.EnumType === Enum.KeyCode) {
		return "KeyCode";
	}

	if (typeIs(value, "Instance") && value.IsA("GuiButton")) {
		return "GuiButton";
	}

	return typeOf(value);
}

function assertValidConfig(config: BindingConfig, actionName: string): void {
	// eslint-disable-next-line flawless/no-known-value-widening -- a config can hold any key at runtime
	const fields: Readonly<Record<string, ConfigField | undefined>> = CONFIG_FIELDS;
	for (const [key, value] of pairs(config)) {
		const field = fields[key];
		if (field === undefined) {
			error(`Binding for action "${actionName}" has an unknown key: ${key}`);
		}

		const valueType = getValueType(value);
		if (valueType !== field.expected) {
			error(
				`Binding for action "${actionName}" has a wrong ${key}: ` +
					`expected ${field.expected}, got ${valueType}`,
			);
		}
	}
}

function assertValidBinding(binding: BindingLike, actionName: string): void {
	if (isUserInputType(binding)) {
		error(
			`UserInputType bindings are not supported: ${tostring(binding)}. Use Enum.KeyCode instead`,
		);
	}

	if (isBindingConfig(binding)) {
		assertValidConfig(binding, actionName);
	} else if (getValueType(binding) !== "KeyCode") {
		error(
			`Binding for action "${actionName}" is not a KeyCode or a config: ${tostring(binding)}`,
		);
	}

	if (!hasInputSource(binding)) {
		error(
			`Binding for action "${actionName}" has no input source. Set a keyCode, ` +
				"a directional key, a modifier, pointerIndex or uiButton",
		);
	}
}

function createInputBinding(binding: BindingLike, inputAction: InputAction): void {
	const inputBinding = new Instance("InputBinding");
	if (typeIs(binding, "EnumItem")) {
		inputBinding.KeyCode = binding;
	} else {
		for (const [key, value] of pairs(binding)) {
			inputBinding[CONFIG_FIELDS[key].property] = value;
		}
	}

	inputBinding.Parent = inputAction;
}
