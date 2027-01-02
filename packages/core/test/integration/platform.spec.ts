import { afterThis } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { InputPlatform } from "#src/index";
import {
	bool,
	classifyBinding,
	defineActions,
	defineContexts,
	FluxCore,
	getInputPlatform,
	isInputPlatform,
	onInputPlatformChanged,
	setInputPlatformOverride,
} from "#src/index";

describe("input platform", () => {
	it("should show the bindings of the platform that the player uses", () => {
		expect.assertions(3);

		const core = new FluxCore({
			actions: defineActions({ jump: bool() }),
			contexts: defineContexts({
				gameplay: { bindings: { jump: [Enum.KeyCode.Space, Enum.KeyCode.ButtonA] } },
			}),
		});
		const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
		const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
		afterThis(onInputPlatformChanged(onChanged));
		afterThis(() => {
			setInputPlatformOverride(undefined);
		});

		setInputPlatformOverride("gamepad");
		const shown = core.getBindingsForPlatform({
			action: "jump",
			handle,
			platform: getInputPlatform(),
		});

		expect(listener).toHaveBeenCalledWith("gamepad");
		expect(shown).toStrictEqual([Enum.KeyCode.ButtonA]);
		expect(shown.map((binding) => classifyBinding(binding))).toStrictEqual(["gamepad"]);
	});

	it("should recognize a platform name from a save", () => {
		expect.assertions(2);

		expect(isInputPlatform("gamepad")).toBeTrue();
		expect(isInputPlatform("controller")).toBeFalse();
	});
});
