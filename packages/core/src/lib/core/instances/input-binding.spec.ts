import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { BindingLike } from "../../bindings/binding-types";
import { assertValidBindings, setInputBindings } from "./input-binding";

function bind(binding: BindingLike): InputBinding {
	const inputAction = new Instance("InputAction");
	inputAction.Name = "aim";
	setInputBindings(inputAction, [binding]);
	const inputBinding = inputAction.FindFirstChildOfClass("InputBinding");
	assert(inputBinding, "no InputBinding was made");
	return inputBinding;
}

function check(binding: BindingLike): () => void {
	return () => {
		assertValidBindings([binding], "aim");
	};
}

describe("input-binding", () => {
	describe("assertValidBindings", () => {
		it("should reject a later binding that is not valid", () => {
			expect.assertions(1);

			expect(() => {
				assertValidBindings([Enum.KeyCode.Space, {}], "aim");
			}).toThrow('Binding for action "aim" has no input source');
		});

		it("should accept valid bindings", () => {
			expect.assertions(1);

			expect(() => {
				assertValidBindings(
					[
						Enum.KeyCode.Space,
						{ pointerIndex: 1 },
						{ uiButton: new Instance("TextButton") },
					],
					"aim",
				);
			}).never.toThrow();
		});

		it("should throw on UserInputType bindings", () => {
			expect.assertions(1);

			expect(check(fromAny(Enum.UserInputType.MouseButton2))).toThrow(
				"UserInputType bindings are not supported: Enum.UserInputType.MouseButton2",
			);
		});

		it.each<[string, unknown]>([
			["Enum.Material.Wood", Enum.Material.Wood],
			["Space", "Space"],
		])("should throw on %s, which is not a KeyCode or a config", (text, binding) => {
			expect.assertions(1);

			expect(check(fromAny(binding))).toThrow(
				`Binding for action "aim" is not a KeyCode or a config: ${text}`,
			);
		});

		it("should throw on a config key that it does not know", () => {
			expect.assertions(1);

			expect(check(fromAny({ keyCode: Enum.KeyCode.F, threshold: 0.5 }))).toThrow(
				'Binding for action "aim" has an unknown key: threshold',
			);
		});

		it.each<[string, string, unknown]>([
			["backward", "KeyCode, got EnumItem", Enum.Material.Wood],
			["clampMagnitudeToOne", "boolean, got string", "true"],
			["down", "KeyCode, got string", "S"],
			["forward", "KeyCode, got number", 119],
			["keyCode", "KeyCode, got EnumItem", Enum.UserInputType.MouseButton2],
			["left", "KeyCode, got boolean", true],
			["pointerIndex", "number, got string", "1"],
			["pressedThreshold", "number, got string", "x"],
			["primaryModifier", "KeyCode, got table", {}],
			["releasedThreshold", "number, got boolean", false],
			["responseCurve", "number, got Vector2", Vector2.one],
			["right", "KeyCode, got EnumItem", Enum.Material.Wood],
			["scale", "number, got Vector3", Vector3.one],
			["secondaryModifier", "KeyCode, got string", "LeftShift"],
			["uiButton", "GuiButton, got Instance", new Instance("Frame")],
			["up", "KeyCode, got string", "W"],
			["vector2Scale", "Vector2, got number", 2],
			["vector3Scale", "Vector3, got Vector2", Vector2.one],
		])("should throw when %s is not a %s", (key, types, value) => {
			expect.assertions(1);

			const binding = { [key]: value };

			expect(check(fromAny(binding))).toThrow(
				`Binding for action "aim" has a wrong ${key}: expected ${types}`,
			);
		});

		it("should throw naming the action when a binding has no input source", () => {
			expect.assertions(1);

			expect(check({ pressedThreshold: 0.5 })).toThrow(
				'Binding for action "aim" has no input source. Set a keyCode, a directional key',
			);
		});
	});

	describe("setInputBindings", () => {
		it("should replace the bindings that the action has", () => {
			expect.assertions(2);

			const inputAction = new Instance("InputAction");
			setInputBindings(inputAction, [Enum.KeyCode.Space]);
			const old = inputAction.GetChildren()[0]!;
			setInputBindings(inputAction, [Enum.KeyCode.F, Enum.KeyCode.G]);

			expect(old.Parent).toBeUndefined();
			expect(
				inputAction
					.GetChildren()
					.filter((child) => classIs(child, "InputBinding"))
					.map((child) => child.KeyCode),
			).toStrictEqual([Enum.KeyCode.F, Enum.KeyCode.G]);
		});

		it("should bind a raw KeyCode", () => {
			expect.assertions(1);

			expect(bind(Enum.KeyCode.Space).KeyCode).toBe(Enum.KeyCode.Space);
		});

		it.each<[string, WritablePropertyNames<InputBinding>, unknown]>([
			["backward", "Backward", Enum.KeyCode.S],
			["down", "Down", Enum.KeyCode.S],
			["forward", "Forward", Enum.KeyCode.W],
			["keyCode", "KeyCode", Enum.KeyCode.C],
			["left", "Left", Enum.KeyCode.A],
			["primaryModifier", "PrimaryModifier", Enum.KeyCode.LeftControl],
			["right", "Right", Enum.KeyCode.D],
			["secondaryModifier", "SecondaryModifier", Enum.KeyCode.LeftShift],
			["up", "Up", Enum.KeyCode.W],
			["pointerIndex", "PointerIndex", 2],
			["uiButton", "UIButton", new Instance("TextButton")],
		])("should map the input source %s onto %s", (key, property, value) => {
			expect.assertions(1);

			expect(bind(fromAny({ [key]: value }))[property]).toBe(value);
		});

		it.each<[string, WritablePropertyNames<InputBinding>, unknown]>([
			["clampMagnitudeToOne", "ClampMagnitudeToOne", false],
			["pressedThreshold", "PressedThreshold", 0.75],
			["releasedThreshold", "ReleasedThreshold", 0.25],
			["responseCurve", "ResponseCurve", 2],
			["scale", "Scale", 3],
			["vector2Scale", "Vector2Scale", new Vector2(2, 3)],
			["vector3Scale", "Vector3Scale", new Vector3(2, 3, 4)],
		])("should map the setting %s onto %s", (key, property, value) => {
			expect.assertions(1);

			const binding = fromAny<BindingLike, object>({
				[key]: value,
				keyCode: Enum.KeyCode.Thumbstick1,
			});

			expect(bind(binding)[property]).toBe(value);
		});

		it("should map chord modifiers onto the InputBinding", () => {
			expect.assertions(3);

			const binding = bind({
				keyCode: Enum.KeyCode.C,
				primaryModifier: Enum.KeyCode.LeftControl,
				secondaryModifier: Enum.KeyCode.LeftShift,
			});

			expect(binding.KeyCode).toBe(Enum.KeyCode.C);
			expect(binding.PrimaryModifier).toBe(Enum.KeyCode.LeftControl);
			expect(binding.SecondaryModifier).toBe(Enum.KeyCode.LeftShift);
		});

		it("should leave the secondary modifier unset for a two-key chord", () => {
			expect.assertions(2);

			const binding = bind({
				keyCode: Enum.KeyCode.C,
				primaryModifier: Enum.KeyCode.LeftControl,
			});

			expect(binding.PrimaryModifier).toBe(Enum.KeyCode.LeftControl);
			expect(binding.SecondaryModifier).toBe(Enum.KeyCode.None);
		});
	});
});
