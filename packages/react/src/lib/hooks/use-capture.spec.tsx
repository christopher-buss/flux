import { fromAny } from "@flux/test-utils";
import {
	act,
	render,
	unstable_clearYields,
	unstable_flushNumberOfYields,
	unstable_yieldValue,
} from "@flux/test-utils/react";
import type { AllActions, CaptureToken, InputHandle } from "@rbxts/flux";
import { describe, expect, it, jest } from "@rbxts/jest-globals";
import React, { memo, StrictMode, useEffect, useState } from "@rbxts/react";
import { flushSync } from "@rbxts/react-roblox";

import type { TestActions } from "#test/helpers/input";
import { FRAME_TIME, HOLD_THRESHOLD } from "#test/helpers/input";
import {
	createConcurrentRoot,
	enableDevelopmentMode,
	makeLog,
	makeRenderCounter,
} from "#test/helpers/probes";
import { createTestFlux } from "#test/helpers/unit/flux";
import type { UseCaptureOptions } from "./use-capture";
import { createUseCapture, createUseCaptureAction } from "./use-capture";

type JumpToken = CaptureToken<TestActions, "jump">;

interface CaptureProbeProps {
	readonly action?: "interact" | "jump";
	readonly options?: Pick<UseCaptureOptions<TestActions, "jump">, "debugLabel" | "enabled">;
}

interface CaptureReads {
	readonly canceled: boolean;
	readonly getValue: boolean;
	readonly pressed: boolean;
}

function createCaptureHook() {
	const flux = createTestFlux();
	const { core, FluxProvider, handle, useFluxContext } = flux;
	const state = core.getState(handle);
	const useCapture = createUseCapture(useFluxContext);
	const reads = makeLog<CaptureReads>();
	const tokens = makeLog<JumpToken>();

	function CaptureProbe({ action = "jump", options }: CaptureProbeProps): React.ReactNode {
		const token = useCapture(action, options);
		tokens.push(token);
		reads.push({
			canceled: token.canceled(),
			getValue: token.getValue(),
			pressed: token.pressed(),
		});
		return undefined;
	}

	return {
		...flux,
		CaptureProbe,
		captureToken: <A extends AllActions<TestActions>>(action: A) => {
			const captured = makeLog<CaptureToken<TestActions, A>>();

			function Probe(): React.ReactNode {
				captured.push(useCapture(action));
				return undefined;
			}

			render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);
			const token = captured.last();
			assert(token !== undefined, "the probe did not render");
			return token;
		},
		countCaptures: () => state.debugCaptures("jump").size(),
		getToken: () => {
			const token = tokens.last();
			assert(token !== undefined, "the probe did not render");
			return token;
		},
		reads: reads.entries,
		registerAs: (target: InputHandle) => {
			core.registerAs({
				contexts: ["gameplay"],
				handle: target,
				parent: new Instance("Folder"),
			});
		},
		setInput: (input: Partial<Record<"interact" | "jump", boolean>>) => {
			for (const [action, isDown] of pairs(input)) {
				core.simulateAction({ action, handle, value: isDown });
			}

			core.update(FRAME_TIME);
		},
		state,
		tokens: tokens.entries,
		useCapture,
		useCaptureAction: createUseCaptureAction(useFluxContext),
	};
}

describe("use-capture", () => {
	describe("useCapture", () => {
		describe("lifecycle", () => {
			it("should capture on mount and release on unmount", () => {
				expect.assertions(3);

				const { CaptureProbe, FluxProvider, setInput, state } = createCaptureHook();

				const { unmount } = render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });

				expect(state.pressed("jump")).toBeFalse();
				expect(state.rawPressed("jump")).toBeTrue();

				setInput({ jump: false });
				unmount();
				setInput({ jump: true });

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should return a defined token that reads inert before the effect runs", () => {
				expect.assertions(2);

				const { CaptureProbe, FluxProvider, reads, setInput, tokens } = createCaptureHook();
				setInput({ jump: true });

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);

				expect(tokens()[0]).toBeDefined();
				expect(reads()[0]).toStrictEqual({
					canceled: false,
					getValue: false,
					pressed: false,
				});
			});

			it("should keep the token and the capture across re-renders", () => {
				expect.assertions(4);

				const { CaptureProbe, FluxProvider, state, tokens } = createCaptureHook();
				const spy = jest.spyOn(state, "capture");

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe options={{ debugLabel: "first" }} />
					</FluxProvider>,
				);

				expect(spy).toHaveBeenCalledOnce();

				rerender(
					<FluxProvider>
						<CaptureProbe options={{ debugLabel: "second" }} />
					</FluxProvider>,
				);

				expect(tokens()).toHaveLength(2);
				expect(tokens()[0]).toBe(tokens()[1]);
				expect(spy).toHaveBeenCalledOnce();
			});

			it("should not cost an extra render to acquire the capture", () => {
				expect.assertions(1);

				const { CaptureProbe, FluxProvider, tokens } = createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);

				expect(tokens()).toHaveLength(1);
			});

			it("should release the old action and capture the new one when the action changes", () => {
				expect.assertions(2);

				const { CaptureProbe, FluxProvider, setInput, state } = createCaptureHook();

				function readOutside() {
					return { interact: state.pressed("interact"), jump: state.pressed("jump") };
				}

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe action="jump" />
					</FluxProvider>,
				);
				setInput({ interact: true, jump: true });

				expect(readOutside()).toStrictEqual({ interact: true, jump: false });

				setInput({ interact: false, jump: false });
				rerender(
					<FluxProvider>
						<CaptureProbe action="interact" />
					</FluxProvider>,
				);
				setInput({ interact: true, jump: true });

				expect(readOutside()).toStrictEqual({ interact: false, jump: true });
			});

			it.each<[string, string]>([
				["newer", "second"],
				["older", "first"],
			])(
				"should leave the %s sibling owning the action when the other unmounts",
				(_age, kept) => {
					expect.assertions(5);

					enableDevelopmentMode();
					const { CaptureProbe, countCaptures, FluxProvider, setInput, state } =
						createCaptureHook();

					const { rerender } = render(
						<FluxProvider>
							<CaptureProbe key="first" />
							<CaptureProbe key="second" />
						</FluxProvider>,
					);

					expect(countCaptures()).toBe(2);

					rerender(
						<FluxProvider>
							<CaptureProbe key={kept} />
						</FluxProvider>,
					);

					expect(countCaptures()).toBe(1);

					setInput({ jump: true });

					expect(state.pressed("jump")).toBeFalse();
					expect(state.rawPressed("jump")).toBeTrue();

					rerender(<FluxProvider />);

					expect(countCaptures()).toBe(0);
				},
			);

			it("should net exactly one live capture under StrictMode", () => {
				expect.assertions(3);

				enableDevelopmentMode();
				const { CaptureProbe, countCaptures, FluxProvider, getToken, setInput } =
					createCaptureHook();

				const { unmount } = render(
					<StrictMode>
						<FluxProvider>
							<CaptureProbe />
						</FluxProvider>
					</StrictMode>,
				);

				expect(countCaptures()).toBe(1);

				setInput({ jump: true });

				expect(getToken().pressed()).toBeTrue();

				unmount();

				expect(countCaptures()).toBe(0);
			});

			it("should net exactly one live capture across a mount, cleanup, mount cycle", () => {
				expect.assertions(3);

				enableDevelopmentMode();
				const { countCaptures, FluxProvider, state, useCapture } = createCaptureHook();
				const depths = makeLog<number>();
				const spy = jest.spyOn(state, "capture");

				function Probe(): React.ReactNode {
					useCapture("jump");
					useEffect(() => {
						depths.push(countCaptures());
						return () => {
							depths.push(countCaptures());
						};
					}, []);
					return undefined;
				}

				const { rerender } = render(
					<FluxProvider>
						<Probe key="first" />
					</FluxProvider>,
				);
				rerender(
					<FluxProvider>
						<Probe key="second" />
					</FluxProvider>,
				);

				expect(depths.entries()).toStrictEqual([1, 0, 1]);
				expect(spy).toHaveBeenCalledTimes(2);
				expect(countCaptures()).toBe(1);
			});

			it("should read inert and claim nothing after unmount", () => {
				expect.assertions(4);

				const { CaptureProbe, FluxProvider, getToken, setInput, state } =
					createCaptureHook();

				const { unmount } = render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				unmount();
				setInput({ jump: true });

				expect(() => getToken().pressed()).never.toThrow();
				expect(getToken().pressed()).toBeFalse();
				expect(getToken().claim()).toBeFalse();
				expect(state.pressed("jump")).toBeTrue();
			});

			it("should read inert during the commit where the action changes", () => {
				expect.assertions(2);

				const { CaptureProbe, FluxProvider, reads, setInput } = createCaptureHook();

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe action="jump" />
					</FluxProvider>,
				);
				setInput({ jump: true });
				rerender(
					<FluxProvider>
						<CaptureProbe action="jump" />
					</FluxProvider>,
				);

				expect(reads()[1]).toStrictEqual({
					canceled: false,
					getValue: true,
					pressed: true,
				});

				rerender(
					<FluxProvider>
						<CaptureProbe action="interact" />
					</FluxProvider>,
				);

				expect(reads()[2]).toStrictEqual({
					canceled: false,
					getValue: false,
					pressed: false,
				});
			});

			it.each<[string, CaptureProbeProps]>([
				["action", { action: "interact" }],
				["enabled option", { options: { enabled: false } }],
			])("should keep the token live after React abandons a new %s", (_change, abandoned) => {
				expect.assertions(4);

				const { CaptureProbe, FluxProvider, setInput, state, tokens } = createCaptureHook();
				const setters = makeLog<(props: CaptureProbeProps) => void>();
				const committed: CaptureProbeProps = {};

				function PausePoint(): React.ReactNode {
					unstable_yieldValue("pause");
					return undefined;
				}

				const Surface = memo((props: CaptureProbeProps) => {
					return (
						<>
							<CaptureProbe {...props} />
							<PausePoint />
						</>
					);
				});

				function App(): React.ReactNode {
					const [props, setProps] = useState(committed);
					setters.push(setProps);
					return (
						<FluxProvider>
							<Surface {...props} />
							<PausePoint />
						</FluxProvider>
					);
				}

				const root = createConcurrentRoot();
				act(() => {
					root.render(<App />);
				});
				setInput({ jump: true });
				unstable_clearYields();
				setters.last()!(abandoned);
				unstable_flushNumberOfYields(1);

				expect(tokens()).toHaveLength(2);

				act(() => {
					flushSync(() => {
						setters.last()!(committed);
					});
				});

				expect(tokens()).toHaveLength(2);
				expect(state.pressed("jump")).toBeFalse();
				expect(tokens()[0]!.pressed()).toBeTrue();
			});

			it.each<[string, boolean, CaptureProbeProps]>([
				["deliver a cancel raised while the action is unchanged", true, {}],
				[
					"not report the previous action's cancel when the action changes",
					false,
					{ action: "interact" },
				],
				[
					"not report the previous action's cancel when disabled after an action change",
					false,
					{ action: "interact", options: { enabled: false } },
				],
			])("should %s", (_behavior, isCanceled, { action = "jump", options = {} }) => {
				expect.assertions(1);

				const { CaptureProbe, FluxProvider, reads, setInput, state } = createCaptureHook();

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });
				state.capture("jump");
				rerender(
					<FluxProvider>
						<CaptureProbe action={action} options={options} />
					</FluxProvider>,
				);

				expect(reads()[1]).toHaveProperty("canceled", isCanceled);
			});

			it("should report the new action's neutral value when the kind changes", () => {
				expect.assertions(2);

				const { FluxProvider, setInput, useCapture } = createCaptureHook();
				const values = makeLog<boolean | Vector2>();

				function Probe({ action }: { readonly action: "jump" | "move" }): React.ReactNode {
					values.push(useCapture(action).getValue());
					return undefined;
				}

				const { rerender } = render(
					<FluxProvider>
						<Probe action="jump" />
					</FluxProvider>,
				);
				setInput({ jump: true });
				rerender(
					<FluxProvider>
						<Probe action="move" />
					</FluxProvider>,
				);

				expect(values.last()).toBe(Vector2.zero);

				rerender(
					<FluxProvider>
						<Probe action="jump" />
					</FluxProvider>,
				);

				expect(values.last()).toBeFalse();
			});

			it("should release through the token one time", () => {
				expect.assertions(4);

				enableDevelopmentMode();
				const { CaptureProbe, countCaptures, FluxProvider, getToken, setInput, state } =
					createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				getToken().release();

				expect(countCaptures()).toBe(0);

				state.capture("jump");
				setInput({ jump: true });

				expect(() => {
					getToken().release();
				}).never.toThrow();
				expect(countCaptures()).toBe(1);
				expect(getToken().pressed()).toBeFalse();
			});

			it("should still deliver the one-frame canceled() after release", () => {
				expect.assertions(1);

				const { CaptureProbe, FluxProvider, getToken, setInput } = createCaptureHook();

				const { unmount } = render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });
				unmount();

				expect(getToken().canceled()).toBeTrue();
			});

			it("should capture on the explicitly supplied handle", () => {
				expect.assertions(3);

				enableDevelopmentMode();
				const { core, FluxProvider, handle, register, useCapture } = createCaptureHook();
				const explicitHandle = register("gameplay");

				function Probe(): React.ReactNode {
					useCapture({ action: "jump", debugLabel: "partner", handle: explicitHandle });
					return undefined;
				}

				render(
					<FluxProvider>
						<Probe />
					</FluxProvider>,
				);
				core.simulateAction({ action: "jump", handle, value: true });
				core.simulateAction({ action: "jump", handle: explicitHandle, value: true });
				core.update(FRAME_TIME);
				const explicitState = core.getState(explicitHandle);

				expect(core.getState(handle).pressed("jump")).toBeTrue();
				expect(explicitState.pressed("jump")).toBeFalse();
				expect(explicitState.debugCaptures("jump")[0]).toHaveProperty("label", "partner");
			});
		});

		describe("a handle that is not registered", () => {
			it("should read inert after the handle is unregistered and unmount in peace", () => {
				expect.assertions(3);

				const { CaptureProbe, core, FluxProvider, getToken, handle, setInput } =
					createCaptureHook();

				const { unmount } = render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });

				expect(getToken().pressed()).toBeTrue();

				core.unregister(handle);
				const token = getToken();

				expect({
					claim: token.claim(),
					currentDuration: token.currentDuration(),
					getValue: token.getValue(),
					pressed: token.pressed(),
				}).toStrictEqual({
					claim: false,
					currentDuration: 0,
					getValue: false,
					pressed: false,
				});
				expect(unmount).never.toThrow();
			});

			it("should not keep a cancel that the handle had at its end", () => {
				expect.assertions(2);

				const { CaptureProbe, core, FluxProvider, getToken, handle, setInput, state } =
					createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });
				state.capture("jump");

				expect(getToken().canceled()).toBeTrue();

				core.unregister(handle);

				expect(getToken().canceled()).toBeFalse();
			});

			it("should read inert in a new registration of the handle until the next flush", () => {
				expect.assertions(3);

				const { CaptureProbe, core, FluxProvider, getToken, handle, registerAs, setInput } =
					createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				setInput({ jump: true });
				core.unregister(handle);
				registerAs(handle);

				expect(getToken().pressed()).toBeFalse();

				setInput({ jump: true });

				expect(getToken().pressed()).toBeFalse();
				expect(core.getState(handle).pressed("jump")).toBeTrue();
			});

			it("should capture again after a new registration and a flush", () => {
				expect.assertions(3);

				const hook = createCaptureHook();
				const { CaptureProbe, core, FluxProvider, getToken, handle, registerAs } = hook;

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				core.unregister(handle);
				hook.updateAndFlush();

				expect(getToken().pressed()).toBeFalse();

				registerAs(handle);
				hook.flush();
				hook.setInput({ jump: true });

				expect(getToken().pressed()).toBeTrue();
				expect(core.getState(handle).pressed("jump")).toBeFalse();
			});

			it("should capture again after an end and a new registration between two flushes", () => {
				expect.assertions(2);

				const hook = createCaptureHook();
				const { CaptureProbe, core, FluxProvider, getToken, handle, registerAs } = hook;

				render(
					<FluxProvider>
						<CaptureProbe />
					</FluxProvider>,
				);
				core.unregister(handle);
				registerAs(handle);
				hook.flush();
				hook.setInput({ jump: true });

				expect(getToken().pressed()).toBeTrue();
				expect(core.getState(handle).pressed("jump")).toBeFalse();
			});

			it("should not capture a new registration while enabled is false", () => {
				expect.assertions(1);

				enableDevelopmentMode();
				const { CaptureProbe, core, flush, FluxProvider, handle, registerAs } =
					createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: false }} />
					</FluxProvider>,
				);
				core.unregister(handle);
				registerAs(handle);
				flush();

				expect(core.getState(handle).debugCaptures("jump")).toBeEmpty();
			});

			it("should take no capture when it mounts with an ended handle", () => {
				expect.assertions(2);

				const { CaptureProbe, endHandle, FluxProvider, getToken } = createCaptureHook();

				const { unmount } = render(
					<FluxProvider handle={endHandle()}>
						<CaptureProbe />
					</FluxProvider>,
				);

				expect(getToken().pressed()).toBeFalse();
				expect(unmount).never.toThrow();
			});

			it.each([true, false])(
				"should throw in development for a handle that was never registered, with enabled %s",
				(isEnabled) => {
					expect.assertions(1);

					enableDevelopmentMode();
					const { CaptureProbe, FluxProvider } = createCaptureHook();

					expect(() => {
						render(
							<FluxProvider handle={fromAny(999)}>
								<CaptureProbe options={{ enabled: isEnabled }} />
							</FluxProvider>,
						);
					}).toThrow("handle 999 was never registered");
				},
			);

			it("should capture in production after the first registration and a flush", () => {
				expect.assertions(3);

				const { CaptureProbe, core, flush, FluxProvider, getToken, registerAs } =
					createCaptureHook();
				const late = fromAny<InputHandle, number>(999);

				render(
					<FluxProvider handle={late}>
						<CaptureProbe />
					</FluxProvider>,
				);

				expect(getToken().pressed()).toBeFalse();

				registerAs(late);
				flush();
				core.simulateAction({ action: "jump", handle: late, value: true });
				core.update(FRAME_TIME);

				expect(getToken().pressed()).toBeTrue();
				expect(core.getState(late).pressed("jump")).toBeFalse();
			});
		});

		describe("options", () => {
			it("should not capture on mount when enabled is false", () => {
				expect.assertions(2);

				enableDevelopmentMode();
				const { CaptureProbe, countCaptures, FluxProvider, setInput, state } =
					createCaptureHook();

				render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: false }} />
					</FluxProvider>,
				);

				expect(countCaptures()).toBe(0);

				setInput({ jump: true });

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should capture when enabled flips true and release when it flips false", () => {
				expect.assertions(4);

				enableDevelopmentMode();
				const { CaptureProbe, countCaptures, FluxProvider, setInput, state } =
					createCaptureHook();

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: false }} />
					</FluxProvider>,
				);
				rerender(
					<FluxProvider>
						<CaptureProbe options={{ enabled: true }} />
					</FluxProvider>,
				);

				expect(countCaptures()).toBe(1);

				setInput({ jump: true });

				expect(state.pressed("jump")).toBeFalse();

				setInput({ jump: false });
				rerender(
					<FluxProvider>
						<CaptureProbe options={{ enabled: false }} />
					</FluxProvider>,
				);

				expect(countCaptures()).toBe(0);

				setInput({ jump: true });

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should read inert through the token while disabled", () => {
				expect.assertions(1);

				const { CaptureProbe, FluxProvider, reads, setInput } = createCaptureHook();

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: true }} />
					</FluxProvider>,
				);
				setInput({ jump: true });

				for (const isEnabled of [true, false, true]) {
					rerender(
						<FluxProvider>
							<CaptureProbe options={{ enabled: isEnabled }} />
						</FluxProvider>,
					);
				}

				expect(reads().map(({ pressed }) => pressed)).toStrictEqual([
					false,
					true,
					false,
					false,
				]);
			});

			it("should not leak captures across repeated enabled toggles", () => {
				expect.assertions(3);

				enableDevelopmentMode();
				const { CaptureProbe, countCaptures, FluxProvider } = createCaptureHook();

				const { rerender, unmount } = render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: true }} />
					</FluxProvider>,
				);

				function setEnabled(isEnabled: boolean): void {
					rerender(
						<FluxProvider>
							<CaptureProbe options={{ enabled: isEnabled }} />
						</FluxProvider>,
					);
				}

				for (const _ of $range(1, 5)) {
					setEnabled(false);
					setEnabled(true);
				}

				expect(countCaptures()).toBe(1);

				setEnabled(false);

				expect(countCaptures()).toBe(0);

				unmount();

				expect(countCaptures()).toBe(0);
			});

			it("should deliver the one-frame cancel when disabled mid-press", () => {
				expect.assertions(2);

				const { CaptureProbe, FluxProvider, getToken, setInput } = createCaptureHook();

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe options={{ enabled: true }} />
					</FluxProvider>,
				);
				setInput({ jump: true });
				rerender(
					<FluxProvider>
						<CaptureProbe options={{ enabled: false }} />
					</FluxProvider>,
				);

				expect(getToken().canceled()).toBeTrue();
				expect(getToken().pressed()).toBeFalse();
			});

			it("should label each capture with the debugLabel of its own render", () => {
				expect.assertions(2);

				enableDevelopmentMode();
				const { CaptureProbe, FluxProvider, state } = createCaptureHook();

				function readLabels(action: "interact" | "jump"): Array<string | undefined> {
					return state.debugCaptures(action).map(({ label }) => label);
				}

				const { rerender } = render(
					<FluxProvider>
						<CaptureProbe options={{ debugLabel: "pause-menu" }} />
					</FluxProvider>,
				);

				expect(readLabels("jump")).toStrictEqual(["pause-menu"]);

				rerender(
					<FluxProvider>
						<CaptureProbe action="interact" options={{ debugLabel: "hud" }} />
					</FluxProvider>,
				);

				expect(readLabels("interact")).toStrictEqual(["hud"]);
			});
		});

		describe("token reads", () => {
			it("should report inert Bool reads before the capture lands", () => {
				expect.assertions(2);

				enableDevelopmentMode();
				const { countCaptures, FluxProvider, setInput, useCapture } = createCaptureHook();
				const reads = makeLog<Record<string, boolean | number>>();
				setInput({ jump: true });

				function Probe(): React.ReactNode {
					const token = useCapture("jump");
					reads.push({
						canceled: token.canceled(),
						claim: token.claim(),
						currentDuration: token.currentDuration(),
						getValue: token.getValue(),
						justPressed: token.justPressed(),
						justReleased: token.justReleased(),
						ongoing: token.ongoing(),
						pressed: token.pressed(),
						previousDuration: token.previousDuration(),
						triggered: token.triggered(),
					});
					token.release();
					return undefined;
				}

				render(
					<FluxProvider>
						<Probe />
					</FluxProvider>,
				);

				expect(reads.entries()[0]).toStrictEqual({
					canceled: false,
					claim: false,
					currentDuration: 0,
					getValue: false,
					justPressed: false,
					justReleased: false,
					ongoing: false,
					pressed: false,
					previousDuration: 0,
					triggered: false,
				});
				expect(countCaptures()).toBe(1);
			});

			it("should read each axis kind inert first and live once the capture lands", () => {
				expect.assertions(2);

				const { core, FluxProvider, handle, useCapture } = createCaptureHook();
				const reads = makeLog<Record<string, boolean | number | Vector2 | Vector3>>();

				function pushAxes(): void {
					core.simulateAction({ action: "throttle", handle, value: 0.75 });
					core.simulateAction({ action: "move", handle, value: new Vector2(1, 0) });
					core.simulateAction({ action: "fly", handle, value: new Vector3(1, 0, 0) });
					core.simulateAction({ action: "look", handle, value: new Vector2(4, 2) });
					core.update(FRAME_TIME);
				}

				pushAxes();

				function Probe(): React.ReactNode {
					const throttle = useCapture("throttle");
					const move = useCapture("move");
					const fly = useCapture("fly");
					const look = useCapture("look");

					function readAxes(): void {
						reads.push({
							axis1d: throttle.axis1d(),
							axis3d: fly.axis3d(),
							axisBecameActive: throttle.axisBecameActive(),
							axisBecameInactive: throttle.axisBecameInactive(),
							direction2d: move.direction2d(),
							position2d: look.position2d(),
							valueAxis1d: throttle.getValue(),
							valueAxis3d: fly.getValue(),
							valueDirection2d: move.getValue(),
							valuePosition2d: look.getValue(),
						});
					}

					readAxes();
					useEffect(() => {
						readAxes();
					});
					return undefined;
				}

				render(
					<FluxProvider>
						<Probe />
					</FluxProvider>,
				);

				expect(reads.entries()[0]).toStrictEqual({
					axis1d: 0,
					axis3d: Vector3.zero,
					axisBecameActive: false,
					axisBecameInactive: false,
					direction2d: Vector2.zero,
					position2d: Vector2.zero,
					valueAxis1d: 0,
					valueAxis3d: Vector3.zero,
					valueDirection2d: Vector2.zero,
					valuePosition2d: Vector2.zero,
				});
				expect(reads.entries()[1]).toStrictEqual({
					axis1d: 0.75,
					axis3d: new Vector3(1, 0, 0),
					axisBecameActive: true,
					axisBecameInactive: false,
					direction2d: new Vector2(1, 0),
					position2d: new Vector2(4, 2),
					valueAxis1d: 0.75,
					valueAxis3d: new Vector3(1, 0, 0),
					valueDirection2d: new Vector2(1, 0),
					valuePosition2d: new Vector2(4, 2),
				});
			});

			it("should delegate Bool reads to the token once the capture lands", () => {
				expect.assertions(2);

				const { captureToken, setInput } = createCaptureHook();

				const token = captureToken("jump");
				setInput({ jump: true });

				expect({
					canceled: token.canceled(),
					currentDuration: token.currentDuration(),
					getValue: token.getValue(),
					justPressed: token.justPressed(),
					justReleased: token.justReleased(),
					ongoing: token.ongoing(),
					pressed: token.pressed(),
					previousDuration: token.previousDuration(),
					triggered: token.triggered(),
				}).toStrictEqual({
					canceled: false,
					currentDuration: FRAME_TIME,
					getValue: true,
					justPressed: true,
					justReleased: false,
					ongoing: false,
					pressed: true,
					previousDuration: 0,
					triggered: true,
				});

				setInput({ jump: false });

				expect(token.justReleased()).toBeTrue();
			});

			it("should delegate the trigger timing to the captured token", () => {
				expect.assertions(2);

				const { captureToken, core, handle } = createCaptureHook();
				const token = captureToken("charge");
				core.simulateAction({ action: "charge", handle, value: true });
				core.update(0.2);

				expect(token.ongoing()).toBeTrue();

				core.simulateAction({ action: "charge", handle, value: true });
				core.update(HOLD_THRESHOLD);

				expect(token.previousDuration()).toBeCloseTo(0.2);
			});

			it("should delegate the inactive axis edge and claim to the captured token", () => {
				expect.assertions(2);

				const { captureToken, core, handle } = createCaptureHook();
				const token = captureToken("throttle");
				core.simulateAction({ action: "throttle", handle, value: 0.75 });
				core.update(FRAME_TIME);

				expect(token.claim()).toBeTrue();

				core.simulateAction({ action: "throttle", handle, value: 0 });
				core.update(FRAME_TIME);

				expect(token.axisBecameInactive()).toBeTrue();
			});
		});
	});

	describe("useCaptureAction", () => {
		it("should read a replacement capture token before the next flush", () => {
			expect.assertions(2);

			const { core, FluxProvider, register, setInput, state, useCaptureAction } =
				createCaptureHook();
			const firstToken = state.capture("jump");
			const secondToken = core.getState(register("gameplay")).capture("jump");
			setInput({ jump: true });

			function selectPressed(token: JumpToken): boolean {
				return token.pressed();
			}

			function Probe({ token }: { readonly token: JumpToken }): React.ReactNode {
				return <textlabel Text={`captured:${useCaptureAction(token, selectPressed)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe token={firstToken} />
				</FluxProvider>,
			);

			expect(queryByText("captured:true")).toBeDefined();

			rerender(
				<FluxProvider>
					<Probe token={secondToken} />
				</FluxProvider>,
			);

			expect(queryByText("captured:false")).toBeDefined();
		});

		it("should read a replacement capture selector before the next flush", () => {
			expect.assertions(2);

			const { FluxProvider, setInput, state, useCaptureAction } = createCaptureHook();
			const token = state.capture("jump");
			setInput({ jump: true });

			function Probe({ selector }: { readonly selector: (owned: JumpToken) => boolean }) {
				return <textlabel Text={`selected:${useCaptureAction(token, selector)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe selector={(owned) => owned.pressed()} />
				</FluxProvider>,
			);

			expect(queryByText("selected:true")).toBeDefined();

			rerender(
				<FluxProvider>
					<Probe selector={(owned) => !owned.pressed()} />
				</FluxProvider>,
			);

			expect(queryByText("selected:false")).toBeDefined();
		});

		it("should follow the token of useCapture until the component unmounts", () => {
			expect.assertions(4);

			const { core, FluxProvider, handle, updateAndFlush, useCapture, useCaptureAction } =
				createCaptureHook();
			const counter = makeRenderCounter();

			function Probe(): React.ReactNode {
				counter.tick();
				const isPressed = useCaptureAction(useCapture("jump"), (token) => token.pressed());
				return <textlabel Text={`jump:${isPressed}`} />;
			}

			const { queryByText, unmount } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(counter.get()).toBe(1);

			for (const _ of $range(1, 4)) {
				core.simulateAction({ action: "jump", handle, value: true });
				updateAndFlush();
			}

			expect(queryByText("jump:true")).toBeDefined();
			expect(counter.get()).toBe(2);

			unmount();
			core.simulateAction({ action: "jump", handle, value: false });
			updateAndFlush();

			expect(counter.get()).toBe(2);
		});
	});
});
