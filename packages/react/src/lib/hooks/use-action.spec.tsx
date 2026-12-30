import { fromAny } from "@flux/test-utils";
import {
	act,
	render,
	unstable_clearYields,
	unstable_flushNumberOfYields,
	unstable_yieldValue,
	within,
} from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { describe, expect, it, jest } from "@rbxts/jest-globals";
import React, { StrictMode, useLayoutEffect } from "@rbxts/react";
import { flushSync } from "@rbxts/react-roblox";

import type { TestActionState, TestContexts } from "#test/helpers/input";
import { HOLD_THRESHOLD, TAP_THRESHOLD } from "#test/helpers/input";
import {
	createConcurrentRoot,
	createLabeledJumpProbe,
	enableDevelopmentMode,
	makeLog,
	makeRenderCounter,
} from "#test/helpers/probes";
import { createTestFlux } from "#test/helpers/unit/flux";
import { createUseAction } from "./use-action";

type JumpSelector = (state: TestActionState) => ReadonlyArray<boolean>;

function createActionHook(firstContext?: TestContexts) {
	const flux = createTestFlux(firstContext);
	const useAction = createUseAction(flux.useFluxContext);
	return { ...flux, JumpProbe: createLabeledJumpProbe(useAction), useAction };
}

function countRenders(selector: (state: TestActionState) => defined) {
	const flux = createActionHook();
	const { FluxProvider, useAction } = flux;
	const counter = makeRenderCounter();

	function Probe(): React.ReactNode {
		counter.tick();
		useAction(selector);
		return undefined;
	}

	render(
		<FluxProvider>
			<Probe />
		</FluxProvider>,
	);

	return { ...flux, getRenderCount: counter.get };
}

function selectJump(state: TestActionState): boolean {
	return state.pressed("jump");
}

function selectInteract(state: TestActionState): boolean {
	return state.pressed("interact");
}

function Tail(): React.ReactNode {
	unstable_yieldValue("tail");
	return undefined;
}

describe("useAction", () => {
	describe("selector semantics", () => {
		it("should rerender exactly once per Bool value flip", () => {
			expect.assertions(3);

			const { core, getRenderCount, handle, updateAndFlush } = countRenders(selectJump);

			expect(getRenderCount()).toBe(1);

			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(getRenderCount()).toBe(2);

			core.simulateAction({ action: "jump", handle, value: false });
			updateAndFlush();

			expect(getRenderCount()).toBe(3);
		});

		it("should not rerender when holding a Bool value across flushes", () => {
			expect.assertions(2);

			const { core, getRenderCount, handle, updateAndFlush } = countRenders(selectJump);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(getRenderCount()).toBe(2);

			for (const _ of $range(1, 3)) {
				core.simulateAction({ action: "jump", handle, value: true });
				updateAndFlush();
			}

			expect(getRenderCount()).toBe(2);
		});

		it("should rerender when an Axis1d selector value changes", () => {
			expect.assertions(3);

			const { core, getRenderCount, handle, updateAndFlush } = countRenders((state) => {
				return state.axis1d("throttle");
			});

			expect(getRenderCount()).toBe(1);

			core.simulateAction({ action: "throttle", handle, value: 0.75 });
			updateAndFlush();

			expect(getRenderCount()).toBe(2);

			core.simulateAction({ action: "throttle", handle, value: 0.75 });
			updateAndFlush();

			expect(getRenderCount()).toBe(2);
		});

		it("should rerender only the changed axis when using scalar Vector2 selectors", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, updateAndFlush, useAction } = createActionHook();
			const rendersX = makeRenderCounter();
			const rendersY = makeRenderCounter();

			function ProbeX(): React.ReactNode {
				rendersX.tick();
				useAction((state) => state.direction2d("move").X);
				return undefined;
			}

			function ProbeY(): React.ReactNode {
				rendersY.tick();
				useAction((state) => state.direction2d("move").Y);
				return undefined;
			}

			render(
				<FluxProvider>
					<ProbeX />
					<ProbeY />
				</FluxProvider>,
			);

			expect([rendersX.get(), rendersY.get()]).toStrictEqual([1, 1]);

			core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
			updateAndFlush();

			expect([rendersX.get(), rendersY.get()]).toStrictEqual([2, 1]);
		});

		it("should not rerender for an unchanged Vector2 selector value", () => {
			expect.assertions(2);

			const { core, getRenderCount, handle, updateAndFlush } = countRenders((state) => {
				return state.direction2d("move");
			});
			core.simulateAction({ action: "move", handle, value: new Vector2(0.5, 0.5) });
			updateAndFlush();

			expect(getRenderCount()).toBe(2);

			for (const _ of $range(1, 3)) {
				core.simulateAction({ action: "move", handle, value: new Vector2(0.5, 0.5) });
				updateAndFlush();
			}

			expect(getRenderCount()).toBe(2);
		});

		it("should rerender every flush when a selector returns a fresh table", () => {
			expect.assertions(2);

			const { getRenderCount, updateAndFlush } = countRenders((state) => {
				return [state.pressed("jump")];
			});

			expect(getRenderCount()).toBe(1);

			updateAndFlush();
			updateAndFlush();
			updateAndFlush();

			expect(getRenderCount()).toBe(4);
		});

		it("should throw when a handle comes with no selector", () => {
			expect.assertions(1);

			const { FluxProvider, handle, useAction } = createActionHook();

			function Probe(): React.ReactNode {
				useAction(fromAny(handle));
				return undefined;
			}

			expect(() => {
				render(
					<FluxProvider>
						<Probe />
					</FluxProvider>,
				);
			}).toThrow("useAction requires a selector");
		});
	});

	describe("handle and rerender resync", () => {
		it("should read a replacement explicit handle before the next flush", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, register, updateAndFlush, useAction } =
				createActionHook();
			const secondHandle = register("gameplay");
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			function Probe({ target }: { readonly target: InputHandle }): React.ReactNode {
				return <textlabel Text={`explicit:${useAction(target, selectJump)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe target={handle} />
				</FluxProvider>,
			);

			expect(queryByText("explicit:true")).toBeDefined();

			rerender(
				<FluxProvider>
					<Probe target={secondHandle} />
				</FluxProvider>,
			);

			expect(queryByText("explicit:false")).toBeDefined();
		});

		it("should read a replacement action selector before the next flush", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, updateAndFlush, useAction } = createActionHook();
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			function Probe({ selector }: { readonly selector: typeof selectJump }) {
				return <textlabel Text={`selected:${useAction(selector)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe selector={selectJump} />
				</FluxProvider>,
			);

			expect(queryByText("selected:true")).toBeDefined();

			rerender(
				<FluxProvider>
					<Probe selector={selectInteract} />
				</FluxProvider>,
			);

			expect(queryByText("selected:false")).toBeDefined();
		});

		it("should read the replacement Provider handle before the next flush", () => {
			expect.assertions(3);

			const { core, flush, FluxProvider, handle, JumpProbe, register, updateAndFlush } =
				createActionHook();
			const secondHandle = register("gameplay");
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			const { queryByText, rerender } = render(
				<FluxProvider>
					<JumpProbe label="probe" />
				</FluxProvider>,
			);
			flush();

			expect(queryByText("probe:true")).toBeDefined();

			rerender(
				<FluxProvider handle={secondHandle}>
					<JumpProbe label="probe" />
				</FluxProvider>,
			);

			expect(queryByText("probe:false")).toBeDefined();

			flush();

			expect(queryByText("probe:false")).toBeDefined();
		});

		it("should track distinct handles when siblings use the explicit-handle overload", () => {
			expect.assertions(2);

			const { core, FluxProvider, register, updateAndFlush, useAction } = createActionHook();
			const explicitA = register("gameplay");
			const explicitB = register("gameplay");

			function Probe({ label, target }: Readonly<{ label: string; target: InputHandle }>) {
				return <textlabel Text={`${label}:${useAction(target, selectJump)}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe label="a" target={explicitA} />
					<Probe label="b" target={explicitB} />
				</FluxProvider>,
			);
			core.simulateAction({ action: "jump", handle: explicitA, value: true });
			updateAndFlush();

			expect(queryByText("a:true")).toBeDefined();
			expect(queryByText("b:false")).toBeDefined();
		});

		it("should mix default and explicit handles in the same component", () => {
			expect.assertions(3);

			const { core, FluxProvider, handle, register, updateAndFlush, useAction } =
				createActionHook();
			const explicitHandle = register("gameplay");

			function Probe(): React.ReactNode {
				const isDefaultJump = useAction(selectJump);
				const isExplicitJump = useAction(explicitHandle, selectJump);
				return <textlabel Text={`${isDefaultJump}|${isExplicitJump}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(queryByText("false|false")).toBeDefined();

			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("true|false")).toBeDefined();

			core.simulateAction({ action: "jump", handle, value: true });
			core.simulateAction({ action: "jump", handle: explicitHandle, value: true });
			updateAndFlush();

			expect(queryByText("true|true")).toBeDefined();
		});

		it("should leave explicit-handle consumers unaffected when the Provider handle prop swaps", () => {
			expect.assertions(2);

			const { core, flush, FluxProvider, register, updateAndFlush, useAction } =
				createActionHook();
			const secondHandle = register("gameplay");
			const explicitHandle = register("gameplay");
			core.simulateAction({ action: "jump", handle: explicitHandle, value: true });
			updateAndFlush();

			function Explicit(): React.ReactNode {
				return <textlabel Text={`explicit:${useAction(explicitHandle, selectJump)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Explicit />
				</FluxProvider>,
			);
			flush();

			expect(queryByText("explicit:true")).toBeDefined();

			rerender(
				<FluxProvider handle={secondHandle}>
					<Explicit />
				</FluxProvider>,
			);
			flush();

			expect(queryByText("explicit:true")).toBeDefined();
		});
	});

	describe("a handle that is not registered", () => {
		it("should read no input and let the other components update", () => {
			expect.assertions(3);

			const { core, FluxProvider, handle, register, updateAndFlush, useAction } =
				createActionHook();
			const removed = register("gameplay");

			function Probe({ label, target }: Readonly<{ label: string; target: InputHandle }>) {
				return <textlabel Text={`${label}:${useAction(target, selectJump)}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe label="removed" target={removed} />
					<Probe label="kept" target={handle} />
				</FluxProvider>,
			);
			core.simulateAction({ action: "jump", handle: removed, value: true });
			updateAndFlush();

			expect(queryByText("removed:true")).toBeDefined();

			core.unregister(removed);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("removed:false")).toBeDefined();
			expect(queryByText("kept:true")).toBeDefined();
		});

		it("should read the real input after a later registration", () => {
			expect.assertions(2);

			const { core, endHandle, FluxProvider, JumpProbe, updateAndFlush } = createActionHook();
			const late = endHandle();

			const { queryByText } = render(
				<FluxProvider handle={late}>
					<JumpProbe label="late" />
				</FluxProvider>,
			);

			expect(queryByText("late:false")).toBeDefined();

			core.registerAs({
				contexts: ["gameplay"],
				handle: late,
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle: late, value: true });
			updateAndFlush();

			expect(queryByText("late:true")).toBeDefined();
		});

		it("should make the inert state one time for each component", () => {
			expect.assertions(2);

			const { core, endHandle, FluxProvider, updateAndFlush, useAction } = createActionHook();
			const ended = endHandle();
			const spy = jest.spyOn(core, "getInertState");

			function Probe({ label }: Readonly<{ label: string }>) {
				return (
					<textlabel Text={`${label}:${useAction((state) => state.pressed("jump"))}`} />
				);
			}

			const { queryByText, rerender } = render(
				<FluxProvider handle={ended}>
					<Probe label="first" />
				</FluxProvider>,
			);
			updateAndFlush();
			updateAndFlush();
			rerender(
				<FluxProvider handle={ended}>
					<Probe label="second" />
				</FluxProvider>,
			);
			updateAndFlush();

			expect(queryByText("second:false")).toBeDefined();
			expect(spy).toHaveBeenCalledOnce();
		});

		it("should not make an inert state for a registered handle", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, JumpProbe, updateAndFlush } = createActionHook();
			const spy = jest.spyOn(core, "getInertState");

			const { queryByText } = render(
				<FluxProvider>
					<JumpProbe label="jump" />
				</FluxProvider>,
			);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();
			expect(spy).never.toHaveBeenCalled();
		});

		it("should throw on an unknown action name", () => {
			expect.assertions(1);

			const { endHandle, FluxProvider, useAction } = createActionHook();
			const ended = endHandle();

			function Probe(): React.ReactNode {
				useAction((state) => state.pressed(fromAny("missing")));
				return undefined;
			}

			expect(() => {
				render(
					<FluxProvider handle={ended}>
						<Probe />
					</FluxProvider>,
				);
			}).toThrow("unknown action: missing");
		});
	});

	describe("a handle that nobody registered", () => {
		it("should throw in development", () => {
			expect.assertions(1);

			enableDevelopmentMode();
			const { FluxProvider, JumpProbe } = createActionHook();

			expect(() => {
				render(
					<FluxProvider handle={fromAny(999)}>
						<JumpProbe label="wrong" />
					</FluxProvider>,
				);
			}).toThrow("handle 999 was never registered");
		});

		it("should read no input in production until it is registered", () => {
			expect.assertions(2);

			const { core, FluxProvider, JumpProbe, updateAndFlush } = createActionHook();
			const late = fromAny<InputHandle, number>(999);

			const { queryByText } = render(
				<FluxProvider handle={late}>
					<JumpProbe label="late" />
				</FluxProvider>,
			);

			expect(queryByText("late:false")).toBeDefined();

			core.registerAs({
				contexts: ["gameplay"],
				handle: late,
				parent: new Instance("Folder"),
			});
			core.simulateAction({ action: "jump", handle: late, value: true });
			updateAndFlush();

			expect(queryByText("late:true")).toBeDefined();
		});
	});

	describe("contexts and triggers", () => {
		it("should reflect bindings activated via addContext and cleared via removeContext", () => {
			expect.assertions(3);

			const { core, FluxProvider, handle, JumpProbe, updateAndFlush } =
				createActionHook("menu");

			const { queryByText } = render(
				<FluxProvider>
					<JumpProbe label="jump" />
				</FluxProvider>,
			);

			expect(queryByText("jump:false")).toBeDefined();

			core.addContext(handle, "gameplay");
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();

			core.removeContext(handle, "gameplay");
			updateAndFlush();

			expect(queryByText("jump:false")).toBeDefined();
		});

		it("should transition press and release across frames", () => {
			expect.assertions(3);

			const { core, FluxProvider, handle, JumpProbe, updateAndFlush } = createActionHook();

			const { queryByText } = render(
				<FluxProvider>
					<JumpProbe label="jump" />
				</FluxProvider>,
			);

			expect(queryByText("jump:false")).toBeDefined();

			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();

			core.simulateAction({ action: "jump", handle, value: false });
			updateAndFlush();

			expect(queryByText("jump:false")).toBeDefined();
		});

		it("should fire a hold trigger after the threshold duration elapses", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, updateAndFlush, useAction } = createActionHook();

			function ChargeProbe(): React.ReactNode {
				return (
					<textlabel Text={`charge:${useAction((state) => state.pressed("charge"))}`} />
				);
			}

			const { queryByText } = render(
				<FluxProvider>
					<ChargeProbe />
				</FluxProvider>,
			);
			core.simulateAction({ action: "charge", handle, value: true });
			updateAndFlush();

			expect(queryByText("charge:false")).toBeDefined();

			core.simulateAction({ action: "charge", handle, value: true });
			updateAndFlush(HOLD_THRESHOLD);

			expect(queryByText("charge:true")).toBeDefined();
		});

		it("should fire a tap trigger on quick press-release within the threshold", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, updateAndFlush, useAction } = createActionHook();

			function DashProbe(): React.ReactNode {
				return <textlabel Text={`dash:${useAction((state) => state.pressed("dash"))}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<DashProbe />
				</FluxProvider>,
			);
			core.simulateAction({ action: "dash", handle, value: true });
			updateAndFlush(TAP_THRESHOLD / 2);

			expect(queryByText("dash:false")).toBeDefined();

			core.simulateAction({ action: "dash", handle, value: false });
			updateAndFlush();

			expect(queryByText("dash:true")).toBeDefined();
		});

		it("should render a claimed action as inert", () => {
			expect.assertions(2);

			const { core, flush, FluxProvider, handle, JumpProbe, updateAndFlush } =
				createActionHook();

			const { queryByText } = render(
				<FluxProvider>
					<JumpProbe label="jump" />
				</FluxProvider>,
			);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();

			core.getState(handle).claim("jump");
			flush();

			expect(queryByText("jump:false")).toBeDefined();
		});

		it("should clear gameplay bindings when a sinking ui context is active", () => {
			expect.assertions(2);

			const { core, FluxProvider, handle, JumpProbe, updateAndFlush } = createActionHook();

			const { queryByText } = render(
				<FluxProvider>
					<JumpProbe label="jump" />
				</FluxProvider>,
			);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();

			core.addContext(handle, "ui");
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:false")).toBeDefined();
		});

		it("should treat flush before any update as a no-op", () => {
			expect.assertions(1);

			const { flush, getRenderCount } = countRenders(selectJump);
			flush();
			flush();

			expect(getRenderCount()).toBe(1);
		});

		it("should run correctly under React.StrictMode without leaking subscriptions", () => {
			expect.assertions(2);

			const { core, flush, FluxProvider, handle, JumpProbe, updateAndFlush } =
				createActionHook();

			const { queryByText, unmount } = render(
				<StrictMode>
					<FluxProvider>
						<JumpProbe label="jump" />
					</FluxProvider>
				</StrictMode>,
			);
			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(queryByText("jump:true")).toBeDefined();

			unmount();
			const spy = jest.spyOn(core, "getState");
			flush();

			expect(spy).never.toHaveBeenCalled();
		});
	});

	describe("interrupted renders", () => {
		it("should publish a first-mount flush before any listener subscribes", () => {
			expect.assertions(3);

			const { core, FluxProvider, handle, updateAndFlush, useAction } = createActionHook();
			const committed = makeLog<boolean>();

			function Probe(): React.ReactNode {
				const isJumping = useAction(selectJump);
				unstable_yieldValue(`read:${isJumping}`);
				useLayoutEffect(() => {
					committed.push(isJumping);
				}, [isJumping]);
				return <textlabel Text={`jump:${isJumping}`} />;
			}

			const { container, render: renderRoot } = createConcurrentRoot();
			unstable_clearYields();
			renderRoot(
				<FluxProvider>
					<Probe />
					<Tail />
				</FluxProvider>,
			);
			unstable_flushNumberOfYields(1);

			expect(unstable_clearYields()).toStrictEqual(["read:false"]);

			core.simulateAction({ action: "jump", handle, value: true });
			updateAndFlush();

			expect(within(container).queryByText("jump:true")).toBeDefined();
			expect(committed.last()).toBeTrue();
		});

		it("should keep the committed fresh-table selection after an alternate reader is abandoned", () => {
			expect.assertions(5);

			const { FluxProvider, useAction } = createActionHook();
			const selections = makeLog<ReadonlyArray<boolean>>();
			const commits = makeLog<string>();
			const originalCalls = makeRenderCounter();
			const alternateCalls = makeRenderCounter();
			const renders = makeRenderCounter();

			function selectOriginal(state: TestActionState): ReadonlyArray<boolean> {
				originalCalls.tick();
				return [state.pressed("jump")];
			}

			function selectAlternate(state: TestActionState): ReadonlyArray<boolean> {
				alternateCalls.tick();
				return [state.pressed("interact")];
			}

			const names = new Map<JumpSelector, string>([
				[selectAlternate, "alternate"],
				[selectOriginal, "original"],
			]);

			function Probe({ selector }: { readonly selector: JumpSelector }): React.ReactNode {
				const selection = useAction(selector);
				const name = names.get(selector);
				renders.tick();
				unstable_yieldValue(tostring(name));
				useLayoutEffect(() => {
					selections.push(selection);
				}, [selection]);
				useLayoutEffect(() => {
					commits.push(tostring(name));
				});
				return <textlabel Text={`jump:${selection[0]}`} />;
			}

			const { container, render: renderRoot } = createConcurrentRoot();

			function renderWith(selector: JumpSelector): void {
				renderRoot(
					<FluxProvider>
						<Probe selector={selector} />
						<Tail />
					</FluxProvider>,
				);
			}

			act(() => {
				renderWith(selectOriginal);
			});
			unstable_clearYields();

			renderWith(selectAlternate);
			unstable_flushNumberOfYields(1);

			expect(unstable_clearYields()).toStrictEqual(["alternate"]);
			expect(commits.entries()).toStrictEqual(["original"]);

			act(() => {
				flushSync(() => {
					renderWith(selectOriginal);
				});
			});

			expect(within(container).queryByText("jump:false")).toBeDefined();
			expect(selections.entries()).toHaveLength(1);
			expect({
				alternateCalls: alternateCalls.get(),
				commits: commits.entries(),
				originalCalls: originalCalls.get(),
				renders: renders.get(),
			}).toStrictEqual({
				alternateCalls: 1,
				commits: ["original", "original"],
				originalCalls: 1,
				renders: 3,
			});
		});
	});
});
