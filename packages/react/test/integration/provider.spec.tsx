import { render } from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { FluxCore } from "@rbxts/flux";
import { describe, expect, it, jest } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { FluxReact } from "#src/index";
import type { TestActions, TestContexts } from "#test/helpers/input";
import { FRAME_TIME, TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { createLabeledJumpProbe } from "#test/helpers/probes";

_G.__DEV__ = true;

function createJumpApp() {
	const core = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
	const { flush, FluxProvider, useAction } = new FluxReact<TestActions, TestContexts>();

	function register(): InputHandle {
		return core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
	}

	return {
		core,
		flush,
		FluxProvider,
		handle: register(),
		JumpProbe: createLabeledJumpProbe(useAction),
		pressJump: (handle: InputHandle) => {
			core.simulateAction(handle, { action: "jump", state: true });
			core.update(FRAME_TIME);
			flush();
		},
		register,
	};
}

describe("provider lifecycle", () => {
	it("should subscribe on mount and unsubscribe on unmount", () => {
		expect.assertions(2);

		const { core, flush, FluxProvider, handle, JumpProbe } = createJumpApp();

		const { unmount } = render(
			<FluxProvider core={core} handle={handle}>
				<JumpProbe label="jump" />
			</FluxProvider>,
		);
		const spy = jest.spyOn(core, "getState");
		flush();

		expect(spy).toHaveBeenCalledOnce();

		unmount();
		spy.mockClear();
		flush();

		expect(spy).never.toHaveBeenCalled();
	});

	it("should let an inner Provider override the outer default handle", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, JumpProbe, pressJump, register } = createJumpApp();
		const innerHandle = register();

		const { queryByText } = render(
			<FluxProvider core={core} handle={handle}>
				<JumpProbe label="outer" />
				<FluxProvider core={core} handle={innerHandle}>
					<JumpProbe label="inner" />
				</FluxProvider>
			</FluxProvider>,
		);
		pressJump(innerHandle);

		expect(queryByText("outer:false")).toBeDefined();
		expect(queryByText("inner:true")).toBeDefined();
	});

	it("should isolate sibling Providers sharing one core and flux", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, JumpProbe, pressJump, register } = createJumpApp();

		const { queryByText } = render(
			<>
				<FluxProvider core={core} handle={handle}>
					<JumpProbe label="a" />
				</FluxProvider>
				<FluxProvider core={core} handle={register()}>
					<JumpProbe label="b" />
				</FluxProvider>
			</>,
		);
		pressJump(handle);

		expect(queryByText("a:true")).toBeDefined();
		expect(queryByText("b:false")).toBeDefined();
	});

	it("should not reach core B when flushing flux A", () => {
		expect.assertions(2);

		const first = createJumpApp();
		const second = createJumpApp();

		render(
			<>
				<first.FluxProvider core={first.core} handle={first.handle}>
					<first.JumpProbe label="a" />
				</first.FluxProvider>
				<second.FluxProvider core={second.core} handle={second.handle}>
					<second.JumpProbe label="b" />
				</second.FluxProvider>
			</>,
		);
		const firstSpy = jest.spyOn(first.core, "getState");
		const secondSpy = jest.spyOn(second.core, "getState");
		first.flush();

		expect(firstSpy).toHaveBeenCalledOnce();
		expect(secondSpy).never.toHaveBeenCalled();
	});

	it("should treat double flush without an update as a no-op", () => {
		expect.assertions(2);

		const { core, flush, FluxProvider, handle, JumpProbe, pressJump } = createJumpApp();

		const { queryByText } = render(
			<FluxProvider core={core} handle={handle}>
				<JumpProbe label="probe" />
			</FluxProvider>,
		);
		pressJump(handle);

		expect(queryByText("probe:true")).toBeDefined();

		flush();

		expect(queryByText("probe:true")).toBeDefined();
	});
});
