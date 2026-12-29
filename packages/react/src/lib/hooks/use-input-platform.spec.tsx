import { afterThis } from "@flux/test-utils";
import { act, cleanup, render } from "@flux/test-utils/react";
import type { InputPlatform } from "@rbxts/flux";
import { setInputPlatformOverride } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { makeRenderCounter } from "#test/helpers/probes";
import { useInputPlatform } from "./use-input-platform";

_G.__DEV__ = true;

function renderOnKeyboard() {
	setInputPlatformOverride("keyboard");
	afterThis(() => {
		cleanup();
		setInputPlatformOverride(undefined);
	});

	const counter = makeRenderCounter();

	function PlatformProbe(): React.ReactNode {
		counter.tick();
		return <textlabel Text={useInputPlatform()} />;
	}

	return { ...render(<PlatformProbe />), getRenderCount: counter.get };
}

function changePlatform(platform: InputPlatform): void {
	act(() => {
		setInputPlatformOverride(platform);
	});
}

describe("useInputPlatform", () => {
	it("should return the current platform", () => {
		expect.assertions(1);

		const { queryByText } = renderOnKeyboard();

		expect(queryByText("keyboard")).toBeDefined();
	});

	it("should re-render when the platform changes", () => {
		expect.assertions(1);

		const { queryByText } = renderOnKeyboard();
		changePlatform("gamepad");

		expect(queryByText("gamepad")).toBeDefined();
	});

	it("should not re-render when the platform is set to what it already was", () => {
		expect.assertions(1);

		const { getRenderCount } = renderOnKeyboard();
		const before = getRenderCount();
		changePlatform("keyboard");

		expect(getRenderCount()).toBe(before);
	});

	it("should stop listening once unmounted", () => {
		expect.assertions(1);

		const { getRenderCount, unmount } = renderOnKeyboard();
		unmount();
		const before = getRenderCount();
		changePlatform("gamepad");

		expect(getRenderCount()).toBe(before);
	});
});
