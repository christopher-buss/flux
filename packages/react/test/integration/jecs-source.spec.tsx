import { act, render } from "@flux/test-utils/react";
import { FluxJecs } from "@rbxts/flux-jecs";
import { world as createWorld } from "@rbxts/jecs";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useEffect } from "@rbxts/react";

import { FluxReact } from "#src/index";
import type { TestActions, TestContexts } from "#test/helpers/input";
import { FRAME_TIME, TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { createLabeledJumpProbe } from "#test/helpers/probes";

function createEntityApp() {
	const world = createWorld();
	const core = new FluxJecs(world, { actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
	const entity = world.entity();
	core.register({ contexts: ["gameplay"], handle: entity, parent: new Instance("Folder") });
	const flux = new FluxReact<
		TestActions,
		TestContexts,
		FluxJecs<TestActions, typeof TEST_CONTEXTS>
	>();

	return {
		core,
		entity,
		flux,
		pressJump: () => {
			core.simulateAction({ action: "jump", handle: entity, value: true });
			core.update(FRAME_TIME);
			flux.flush();
		},
		world,
	};
}

describe("a provider with a Jecs source", () => {
	it("should read the action state of the provider's entity", () => {
		expect.assertions(2);

		const { core, entity, flux, pressJump } = createEntityApp();
		const { FluxProvider, useAction } = flux;
		const JumpProbe = createLabeledJumpProbe(useAction);

		const { queryByText } = render(
			<FluxProvider core={core} handle={entity}>
				<JumpProbe label="jump" />
			</FluxProvider>,
		);

		expect(queryByText("jump:false")).toBeDefined();

		pressJump();

		expect(queryByText("jump:true")).toBeDefined();
	});

	it("should hand components the source and entity, so context toggles sync the tags", () => {
		expect.assertions(4);

		const { core, entity, flux, world } = createEntityApp();
		const { flush, FluxProvider, useActiveContext, useFluxCore, useFluxHandle } = flux;

		function Probe(): React.ReactNode {
			const source = useFluxCore();
			const handle = useFluxHandle();
			const isMenuActive = useActiveContext("menu");
			useEffect(() => {
				source.addContext(handle, "menu");
			}, [source, handle]);

			return (
				<textlabel Text={`menu:${isMenuActive}:${source === core}:${handle === entity}`} />
			);
		}

		expect(world.has(entity, core.contexts.menu)).toBeFalse();

		const { queryByText } = render(
			<FluxProvider core={core} handle={entity}>
				<Probe />
			</FluxProvider>,
		);

		expect(world.has(entity, core.contexts.menu)).toBeTrue();
		expect(queryByText("menu:false:true:true")).toBeDefined();

		flush();

		expect(queryByText("menu:true:true:true")).toBeDefined();
	});

	it("should read bindings and context info for the provider's entity", () => {
		expect.assertions(2);

		const { core, entity, flux } = createEntityApp();
		const { flush, FluxProvider, useBindings, useInputContext } = flux;

		function Probe(): React.ReactNode {
			const [binding] = useBindings("jump");
			const { isActive, priority } = useInputContext("gameplay");
			return <textlabel Text={`${tostring(binding)}:${isActive}:${priority}`} />;
		}

		const { queryByText } = render(
			<FluxProvider core={core} handle={entity}>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText(`${tostring(Enum.KeyCode.Space)}:true:0`)).toBeDefined();

		core.rebind({ action: "jump", bindings: [Enum.KeyCode.J], handle: entity });
		flush();

		expect(queryByText(`${tostring(Enum.KeyCode.J)}:true:0`)).toBeDefined();
	});

	it("should capture an action on the provider's entity and show it", () => {
		expect.assertions(2);

		const { core, entity, flux, pressJump } = createEntityApp();
		const { FluxProvider, useCapture, useCaptureAction } = flux;

		function Probe(): React.ReactNode {
			const isJumping = useCaptureAction(useCapture("jump"), (token) => token.pressed());
			return <textlabel Text={`captured:${isJumping}`} />;
		}

		const { queryByText } = render(
			<FluxProvider core={core} handle={entity}>
				<Probe />
			</FluxProvider>,
		);
		pressJump();

		expect(core.getState(entity).pressed("jump")).toBeFalse();
		expect(queryByText("captured:true")).toBeDefined();
	});

	it("should follow a new entity after the world deleted the first one", () => {
		expect.assertions(3);

		const { core, entity, flux, world } = createEntityApp();
		const { flush, FluxProvider, useAction, useCapture, useCaptureAction } = flux;

		function Probe(): React.ReactNode {
			const isJumping = useCaptureAction(useCapture("jump"), (token) => token.pressed());
			const isInteracting = useAction((state) => state.pressed("interact"));
			return <textlabel Text={`${isJumping}:${isInteracting}`} />;
		}

		const { queryByText, rerender } = render(
			<FluxProvider core={core} handle={entity}>
				<Probe />
			</FluxProvider>,
		);

		world.delete(entity);
		const successor = world.entity();
		core.register({
			contexts: ["gameplay"],
			handle: successor,
			parent: new Instance("Folder"),
		});
		rerender(
			<FluxProvider core={core} handle={successor}>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText("false:false")).toBeDefined();

		core.simulateAction({ action: "jump", handle: successor, value: true });
		core.simulateAction({ action: "interact", handle: successor, value: true });
		core.update(FRAME_TIME);
		flush();

		expect(queryByText("true:true")).toBeDefined();
		expect(core.getState(successor).pressed("jump")).toBeFalse();
	});

	it("should capture again after the entity is registered again", () => {
		expect.assertions(4);

		const { core, entity, flux, pressJump } = createEntityApp();
		const { flush, FluxProvider, useCapture, useCaptureAction } = flux;

		function Probe(): React.ReactNode {
			const isJumping = useCaptureAction(useCapture("jump"), (token) => token.pressed());
			return <textlabel Text={`captured:${isJumping}`} />;
		}

		const { queryByText } = render(
			<FluxProvider core={core} handle={entity}>
				<Probe />
			</FluxProvider>,
		);
		pressJump();

		expect(queryByText("captured:true")).toBeDefined();

		core.unregister(entity);
		act(flush);

		expect(queryByText("captured:false")).toBeDefined();

		core.register({ contexts: ["gameplay"], handle: entity, parent: new Instance("Folder") });
		act(flush);
		pressJump();

		expect(queryByText("captured:true")).toBeDefined();
		expect(core.getState(entity).pressed("jump")).toBeFalse();
	});

	it("should show no input for a deleted entity and still update the others", () => {
		expect.assertions(4);

		const { core, entity, flux, pressJump, world } = createEntityApp();
		const { FluxProvider, useAction, useBindings, useCapture, useCaptureAction } = flux;
		const doomed = world.entity();
		core.register({ contexts: ["gameplay"], handle: doomed, parent: new Instance("Folder") });
		const JumpProbe = createLabeledJumpProbe(useAction);

		function DoomedProbe(): React.ReactNode {
			const isJumping = useAction(doomed, (state) => state.pressed("jump"));
			const token = useCapture({ action: "interact", handle: doomed });
			const isInteracting = useCaptureAction(token, (owned) => owned.pressed());
			const bindingCount = useBindings({ action: "jump", handle: doomed }).size();
			return <textlabel Text={`doomed:${isJumping}:${isInteracting}:${bindingCount}`} />;
		}

		const { queryByText, unmount } = render(
			<FluxProvider core={core} handle={entity}>
				<DoomedProbe />
				<JumpProbe label="kept" />
			</FluxProvider>,
		);
		core.simulateAction({ action: "jump", handle: doomed, value: true });
		core.simulateAction({ action: "interact", handle: doomed, value: true });
		core.update(FRAME_TIME);
		flux.flush();

		expect(queryByText("doomed:true:true:1")).toBeDefined();

		world.delete(doomed);
		pressJump();

		expect(queryByText("doomed:false:false:0")).toBeDefined();
		expect(queryByText("kept:true")).toBeDefined();
		expect(unmount).never.toThrow();
	});
});
