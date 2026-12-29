import { render } from "@flux/test-utils/react";
import { describe, expect, it, jest } from "@rbxts/jest-globals";
import type React from "@rbxts/react";
import { createElement, useState } from "@rbxts/react";

import { createUpdateSignal } from "./update-signal";

describe("createUpdateSignal", () => {
	it("should invoke all subscribed listeners when fire is called", () => {
		expect.assertions(2);

		const signal = createUpdateSignal();
		const [first, firstListener] = jest.fn<void, []>();
		const [second, secondListener] = jest.fn<void, []>();

		signal.subscribe(firstListener);
		signal.subscribe(secondListener);
		signal.fire();

		expect(first).toHaveBeenCalledOnce();
		expect(second).toHaveBeenCalledOnce();
	});

	it("should stop notifying a listener after its disconnect is called", () => {
		expect.assertions(1);

		const signal = createUpdateSignal();
		const [mock, listener] = jest.fn<void, []>();
		const disconnect = signal.subscribe(listener);

		signal.fire();
		disconnect();
		signal.fire();

		expect(mock).toHaveBeenCalledOnce();
	});

	it("should only notify remaining listeners after one is disconnected", () => {
		expect.assertions(2);

		const signal = createUpdateSignal();
		const [first, firstListener] = jest.fn<void, []>();
		const [second, secondListener] = jest.fn<void, []>();
		const disconnectFirst = signal.subscribe(firstListener);
		signal.subscribe(secondListener);

		disconnectFirst();
		signal.fire();

		expect(first).never.toHaveBeenCalled();
		expect(second).toHaveBeenCalledOnce();
	});

	it("should notify a listener one time when it subscribes twice", () => {
		expect.assertions(1);

		const signal = createUpdateSignal();
		const [mock, listener] = jest.fn<void, []>();

		signal.subscribe(listener);
		signal.subscribe(listener);
		signal.fire();

		expect(mock).toHaveBeenCalledOnce();
	});

	it("should give each fire a new version, also with no listener", () => {
		expect.assertions(2);

		const signal = createUpdateSignal();
		const before = signal.getVersion();
		signal.fire();
		const after = signal.getVersion();
		signal.fire();

		expect(after).never.toBe(before);
		expect(signal.getVersion()).never.toBe(after);
	});

	it("should give a listener the new version", () => {
		expect.assertions(1);

		const signal = createUpdateSignal();
		const before = signal.getVersion();
		let received = before;
		signal.subscribe(() => {
			received = signal.getVersion();
		});
		signal.fire();

		expect(received).never.toBe(before);
	});

	it("should commit the updates of the listeners before fire returns", () => {
		expect.assertions(1);

		const signal = createUpdateSignal();
		let setText: (text: string) => void = () => {};

		function renderLabel(): React.ReactNode {
			const [text, setState] = useState("old");
			setText = setState;
			return createElement("textlabel", { Text: text });
		}

		const { queryByText } = render(createElement(renderLabel));
		signal.subscribe(() => {
			setText("new");
		});
		signal.fire();

		expect(queryByText("new")).toBeDefined();
	});
});
