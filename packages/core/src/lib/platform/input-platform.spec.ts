import { afterThis } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { InputPlatform } from "../bindings/classify";
import {
	getInputPlatform,
	onInputPlatformChanged,
	setInputPlatformOverride,
} from "./input-platform";

describe("input platform", () => {
	it("should have no platform where the code does not run on a client", () => {
		expect.assertions(1);

		expect(() => getInputPlatform()).toThrow("client-only");
	});

	it("should give the override to each reader", () => {
		expect.assertions(2);

		afterThis(() => {
			setInputPlatformOverride(undefined);
		});
		const [listener, onChanged] = jest.fn<void, [InputPlatform]>();
		afterThis(onInputPlatformChanged(onChanged));

		setInputPlatformOverride("touch");

		expect(getInputPlatform()).toBe("touch");
		expect(listener).toHaveBeenCalledWith("touch");
	});
});
