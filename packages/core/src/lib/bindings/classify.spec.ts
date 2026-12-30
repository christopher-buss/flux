import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type {
	BoolBindingConfig,
	Direction2dBindingConfig,
	ViewportPositionBindingConfig,
} from "./binding-types";
import {
	classifyBinding,
	filterBindingsByPlatform,
	hasInputSource,
	isInputPlatform,
} from "./classify";

describe("classify", () => {
	describe("classifyBinding", () => {
		it("should classify a keyboard KeyCode as keyboard", () => {
			expect.assertions(1);

			expect(classifyBinding(Enum.KeyCode.Space)).toBe("keyboard");
		});

		it.each([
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
			Enum.KeyCode.Thumbstick2,
			Enum.KeyCode.Thumbstick1Down,
			Enum.KeyCode.Thumbstick1Left,
			Enum.KeyCode.Thumbstick1Right,
			Enum.KeyCode.Thumbstick1Up,
			Enum.KeyCode.Thumbstick2Down,
			Enum.KeyCode.Thumbstick2Left,
			Enum.KeyCode.Thumbstick2Right,
			Enum.KeyCode.Thumbstick2Up,
		])("should classify %s as gamepad", (keyCode) => {
			expect.assertions(1);

			expect(classifyBinding(keyCode)).toBe("gamepad");
		});

		it.each([Enum.KeyCode.TouchDelta, Enum.KeyCode.TouchPinch, Enum.KeyCode.TouchPosition])(
			"should classify %s as touch",
			(keyCode) => {
				expect.assertions(2);

				expect(classifyBinding(keyCode)).toBe("touch");
				expect(classifyBinding({ keyCode })).toBe("touch");
			},
		);

		it.each([
			"up",
			"down",
			"left",
			"right",
			"forward",
			"backward",
			"keyCode",
			"primaryModifier",
			"secondaryModifier",
		])("should classify a config with only %s by that key", (key) => {
			expect.assertions(1);

			expect(classifyBinding({ [key]: Enum.KeyCode.ButtonA })).toBe("gamepad");
		});

		it("should classify a Direction2dBindingConfig with letter keys as keyboard", () => {
			expect.assertions(1);

			const config = {
				down: Enum.KeyCode.S,
				left: Enum.KeyCode.A,
				right: Enum.KeyCode.D,
				up: Enum.KeyCode.W,
			} satisfies Direction2dBindingConfig;

			expect(classifyBinding(config)).toBe("keyboard");
		});

		it("should classify a Direction2dBindingConfig with DPad keys as gamepad", () => {
			expect.assertions(1);

			const config = {
				down: Enum.KeyCode.DPadDown,
				left: Enum.KeyCode.DPadLeft,
				right: Enum.KeyCode.DPadRight,
				up: Enum.KeyCode.DPadUp,
			} satisfies Direction2dBindingConfig;

			expect(classifyBinding(config)).toBe("gamepad");
		});

		it("should classify a config with only primaryModifier by its modifier", () => {
			expect.assertions(1);

			const config = {
				primaryModifier: Enum.KeyCode.LeftShift,
			} satisfies BoolBindingConfig;

			expect(classifyBinding(config)).toBe("keyboard");
		});

		it("should classify a config with only pointerIndex as touch", () => {
			expect.assertions(1);

			const config = {
				pointerIndex: 1,
			} satisfies ViewportPositionBindingConfig;

			expect(classifyBinding(config)).toBe("touch");
		});

		it("should classify a config with only uiButton as touch", () => {
			expect.assertions(1);

			const config = {
				uiButton: new Instance("TextButton"),
			} satisfies BoolBindingConfig;

			expect(classifyBinding(config)).toBe("touch");
		});

		it("should prefer a directional key over keyCode", () => {
			expect.assertions(1);

			const config = {
				keyCode: Enum.KeyCode.Space,
				up: Enum.KeyCode.DPadUp,
			} satisfies Direction2dBindingConfig;

			expect(classifyBinding(config)).toBe("gamepad");
		});

		it("should prefer keyCode over a touch field", () => {
			expect.assertions(1);

			const config = {
				keyCode: Enum.KeyCode.Space,
				uiButton: new Instance("TextButton"),
			} satisfies BoolBindingConfig;

			expect(classifyBinding(config)).toBe("keyboard");
		});

		it("should classify a config with no input source as keyboard", () => {
			expect.assertions(1);

			const config = {
				pressedThreshold: 0.5,
			} satisfies BoolBindingConfig;

			expect(classifyBinding(config)).toBe("keyboard");
		});

		it("should ignore a keycode field holding something other than a KeyCode", () => {
			expect.assertions(1);

			const config: BoolBindingConfig = fromAny({
				keyCode: Enum.UserInputType.MouseButton1,
				uiButton: new Instance("TextButton"),
			});

			expect(classifyBinding(config)).toBe("touch");
		});

		it("should classify a config whose only keycode field is not a KeyCode as keyboard", () => {
			expect.assertions(1);

			const config: BoolBindingConfig = fromAny({
				keyCode: Enum.UserInputType.MouseButton1,
			});

			expect(classifyBinding(config)).toBe("keyboard");
		});
	});

	describe("hasInputSource", () => {
		it("should accept a config naming a KeyCode", () => {
			expect.assertions(1);

			expect(hasInputSource({ keyCode: Enum.KeyCode.Space })).toBeTrue();
		});

		it("should accept a raw KeyCode", () => {
			expect.assertions(1);

			expect(hasInputSource(Enum.KeyCode.Space)).toBeTrue();
		});

		it("should accept a config naming only a touch field", () => {
			expect.assertions(1);

			expect(hasInputSource({ pointerIndex: 1 })).toBeTrue();
		});

		it("should reject a config naming no input source", () => {
			expect.assertions(1);

			expect(hasInputSource({ pressedThreshold: 0.5 })).toBeFalse();
		});

		it("should reject a keycode field holding something other than a KeyCode", () => {
			expect.assertions(1);

			const config: BoolBindingConfig = fromAny({
				keyCode: Enum.UserInputType.MouseButton1,
			});

			expect(hasInputSource(config)).toBeFalse();
		});
	});

	describe("isInputPlatform", () => {
		it("should accept every platform literal", () => {
			expect.assertions(3);

			expect(isInputPlatform("gamepad")).toBeTrue();
			expect(isInputPlatform("keyboard")).toBeTrue();
			expect(isInputPlatform("touch")).toBeTrue();
		});

		it("should reject a string that is not a platform", () => {
			expect.assertions(1);

			expect(isInputPlatform("jump")).toBeFalse();
		});

		it("should reject a non-string value", () => {
			expect.assertions(1);

			expect(isInputPlatform(Enum.KeyCode.Space)).toBeFalse();
		});
	});

	describe("filterBindingsByPlatform", () => {
		it("should filter bindings to only those matching the platform", () => {
			expect.assertions(1);

			const bindings = [
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonA,
				Enum.KeyCode.W,
				Enum.KeyCode.DPadUp,
			];

			const result = filterBindingsByPlatform(bindings, "gamepad");

			expect(result).toStrictEqual([Enum.KeyCode.ButtonA, Enum.KeyCode.DPadUp]);
		});

		it("should return an empty array when no bindings match", () => {
			expect.assertions(1);

			const bindings = [Enum.KeyCode.Space, Enum.KeyCode.W];

			const result = filterBindingsByPlatform(bindings, "gamepad");

			expect(result.size()).toBe(0);
		});
	});
});
