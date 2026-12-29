import { afterThis, fromAny } from "@flux/test-utils";
import { cleanup, render } from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { FluxCore, setInputPlatformOverride } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { createElement } from "@rbxts/react";

import type { TestActions, TestContexts } from "#test/helpers/input";
import { FRAME_TIME, TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { FluxReact } from "./flux-react";
import type { CaptureTokenLike } from "./hooks/use-capture";

_G.__DEV__ = true;

function createFluxApp() {
	const core = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
	const flux = new FluxReact<TestActions, TestContexts>();
	return {
		core,
		flux,
		handle: core.register({ contexts: ["gameplay"], parent: new Instance("Folder") }),
	};
}

function useEachValue(
	flux: FluxReact<TestActions, TestContexts>,
	{ core, handle }: { core: ReturnType<typeof flux.useFluxCore>; handle: InputHandle },
): string {
	const capture = flux.useCapture("interact");
	return [
		`captured=${flux.useCaptureAction(capture, (token) => token.pressed())}`,
		`jump=${flux.useAction((state) => state.pressed("jump"))}`,
		`menu=${flux.useActiveContext("menu")}`,
		`bindings=${flux.useBindings("jump").size()}`,
		`priority=${flux.useInputContext("menu").priority}`,
		`core=${flux.useFluxCore() === core}`,
		`handle=${flux.useFluxHandle() === handle}`,
		`platform=${flux.useInputPlatform()}`,
	].join(" ");
}

describe("fluxReact", () => {
	it("should produce a FluxProvider that accepts a core plus a handle", () => {
		expect.assertions(1);

		const { core, flux, handle } = createFluxApp();
		const element = createElement(flux.FluxProvider, { core, handle });

		expect(element.props.core).toBe(core);
	});

	it("should connect each hook to the provider and to flush", () => {
		expect.assertions(2);

		setInputPlatformOverride("gamepad");
		afterThis(() => {
			cleanup();
			setInputPlatformOverride(undefined);
		});
		const { core, flux, handle } = createFluxApp();

		function Probe(): React.ReactNode {
			return <textlabel Text={useEachValue(flux, { core, handle })} />;
		}

		const { queryByText } = render(
			<flux.FluxProvider core={core} handle={handle}>
				<Probe />
			</flux.FluxProvider>,
		);

		expect(
			queryByText(
				"captured=false jump=false menu=false bindings=1 priority=1 core=true handle=true platform=gamepad",
			),
		).toBeDefined();

		core.simulateAction(handle, { action: "jump", state: true });
		core.simulateAction(handle, { action: "interact", state: true });
		core.addContext(handle, "menu");
		core.update(FRAME_TIME);
		flux.flush();

		expect(
			queryByText(
				"captured=true jump=true menu=true bindings=2 priority=1 core=true handle=true platform=gamepad",
			),
		).toBeDefined();
	});

	it("should work when a caller takes the members out of the instance", () => {
		expect.assertions(2);

		afterThis(cleanup);
		const { core, flux, handle } = createFluxApp();
		const { flush, FluxProvider, useAction } = flux;

		function Probe(): React.ReactNode {
			return <textlabel Text={`jump=${useAction((state) => state.pressed("jump"))}`} />;
		}

		const { queryByText } = render(
			<FluxProvider core={core} handle={handle}>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText("jump=false")).toBeDefined();

		core.simulateAction(handle, { action: "jump", state: true });
		core.update(FRAME_TIME);
		flush();

		expect(queryByText("jump=true")).toBeDefined();
	});

	it.each<[string, (flux: FluxReact<TestActions, TestContexts>) => void]>([
		["useAction", ({ useAction }) => void useAction((state) => state.pressed("jump"))],
		["useActiveContext", ({ useActiveContext }) => void useActiveContext("menu")],
		["useBindings", ({ useBindings }) => void useBindings("jump")],
		["useCapture", ({ useCapture }) => void useCapture("jump")],
		[
			"useCaptureAction",
			({ useCaptureAction }) => {
				useCaptureAction(fromAny<CaptureTokenLike, unknown>({}), () => true);
			},
		],
		["useFluxCore", ({ useFluxCore }) => void useFluxCore()],
		["useFluxHandle", ({ useFluxHandle }) => void useFluxHandle()],
		["useInputContext", ({ useInputContext }) => void useInputContext("menu")],
	])("should throw when %s is used outside a FluxProvider", (_name, useHook) => {
		expect.assertions(1);

		const { flux } = createFluxApp();

		function Probe(): React.ReactNode {
			useHook(flux);
			return undefined;
		}

		expect(() => render(<Probe />)).toThrow("Flux hooks must be used within a FluxProvider");
	});
});
