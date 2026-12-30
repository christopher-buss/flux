import type {
	ActionConfig,
	ActionMap,
	ActionState,
	ActionType,
	ActionValueMap,
	AllActions,
	CaptureOptions,
	CaptureToken,
	InputHandle,
} from "@rbxts/flux";
import { useEffect, useMemo, useRef } from "@rbxts/react";

import { hasInput } from "../flux/has-input";
import type { FluxContextValue, FluxSource } from "../flux/source-types";
import { useVersionedSnapshot } from "../store/snapshot";
import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * What `useCapture` captures. A new object does not capture again.
 *
 * @template Actions - The action map type.
 * @template A - The action name.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 */
export interface UseCaptureOptions<
	Actions extends ActionMap,
	A extends AllActions<Actions>,
	Handle extends number = InputHandle,
> {
	/** The action to capture. */
	readonly action: A;

	/**
	 * A name for the capture in `debugCaptures`. A changed name applies to the
	 * next capture, and not to the one that the component holds.
	 */
	readonly debugLabel?: string;

	/**
	 * Whether the component holds the capture; `true` by default.
	 *
	 * Use it when a condition decides the owner while the component stays
	 * mounted, such as a focused element. `false` releases the capture, and
	 * `true` captures the action again.
	 */
	readonly enabled?: boolean;

	/** The handle to capture on. The one of the provider when omitted. */
	readonly handle?: Handle;
}

/**
 * The type of the `useCapture` hook. It takes an action name and captures that
 * action while the component is mounted. It returns a token that reads it.
 *
 * The token is the same object until the action, the handle, the core or
 * `enabled` changes, or the handle is registered again. Each of these gives a
 * new token: read that one, and do not keep the earlier one.
 *
 * The capture starts after the first commit. Before that, and after the
 * release, each read of the token is inert, so you never check who holds the
 * action. Only `canceled` still reports the press that the release interrupted.
 * Do not keep the token after the component unmounts.
 *
 * The end of a handle ends its capture, and the token then reads inert. When
 * you register the handle again, the component captures again after the next
 * `flush`. With `_G.__DEV__` set to `true`, the hook throws for a handle that
 * was never registered. Without it, the capture starts after the first
 * registration and the next `flush`.
 *
 * Give one object with the action and a handle to capture on that handle and
 * not on the one of the provider. The object can also have the other options.
 *
 * @template Actions - The action map type.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 * @example
 * ```tsx
 * const confirm = useCapture("confirm");
 * const interact = useCapture("interact", { enabled: isFocused });
 * const boost = useCapture({ action: "boost", enabled: isFocused, handle: vehicle });
 * ```
 */
export interface FluxUseCapture<Actions extends ActionMap, Handle extends number = InputHandle> {
	<A extends AllActions<Actions>>(
		action: A,
		options?: Pick<UseCaptureOptions<Actions, A>, "debugLabel" | "enabled">,
	): CaptureToken<Actions, A>;
	<A extends AllActions<Actions>>(
		options: UseCaptureOptions<Actions, A, Handle>,
	): CaptureToken<Actions, A>;
}

/**
 * The methods that the capture token of every action has. `useCaptureAction`
 * takes any token that has them.
 */
export interface CaptureTokenLike {
	/** Whether the action was canceled in this frame. */
	canceled(): boolean;
	/** Claims the action for the rest of the frame. */
	claim(): boolean;
	/** How long the current trigger state has been active, in seconds. */
	currentDuration(): number;
	/** Whether the trigger of the action started and did not complete. */
	ongoing(): boolean;
	/** How long the previous trigger state lasted, in seconds. */
	previousDuration(): number;
	/** Releases the capture. */
	release(): void;
	/** Whether the action triggered in this frame. */
	triggered(): boolean;
}

/**
 * The type of the `useCaptureAction` hook. It takes a token of `useCapture` and
 * a selector, which gets a value from the token, and returns that value. The
 * component renders again only when a flush changes the value.
 *
 * @template Token - The token type.
 * @template R - The type of the selected value.
 * @example
 * ```tsx
 * const confirm = useCapture("confirm");
 * const isConfirming = useCaptureAction(confirm, (token) => token.pressed());
 * ```
 */
export type FluxUseCaptureAction = <Token extends CaptureTokenLike, R>(
	token: Token,
	selector: (token: Token) => R,
) => R;

type CaptureValue = ActionValueMap[ActionType];

type ActionOfEachType = { readonly [Type in ActionType]: ActionConfig<Type> };

type TokenOfEachType = CaptureToken<ActionOfEachType, "Bool"> &
	CaptureToken<ActionOfEachType, "Direction1D"> &
	CaptureToken<ActionOfEachType, "Direction2D"> &
	CaptureToken<ActionOfEachType, "Direction3D"> &
	CaptureToken<ActionOfEachType, "ViewportPosition">;

interface CaptureReads extends Omit<TokenOfEachType, "getValue"> {
	getValue(): CaptureValue;
}

interface CaptureTarget<Actions extends ActionMap, Contexts extends string, Handle extends number> {
	readonly action: AllActions<Actions>;
	readonly core: FluxSource<Actions, Contexts, Handle>;
	readonly handle: Handle;
	readonly neutralValue: CaptureValue;
	readonly state: ActionState<Actions> | undefined;
}

interface CaptureHold<Target> {
	readonly isCurrent: () => boolean;
	isReleased: boolean;
	readonly target: Target;
	readonly token: CaptureReads;
}

interface TokenScope<Target> {
	readonly holdRef: { readonly current: CaptureHold<Target> | undefined };
	readonly isEnabled: boolean;
	readonly target: Target;
}

export function createUseCapture<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseCapture<Actions, Handle> {
	type Target = CaptureTarget<Actions, Contexts, Handle>;

	function useCapture<A extends AllActions<Actions>>(
		actionOrOptions: A | UseCaptureOptions<Actions, A, Handle>,
		maybeOptions: Pick<UseCaptureOptions<Actions, A>, "debugLabel" | "enabled"> = {},
	): CaptureToken<Actions, A> {
		const { core, handle: defaultHandle, subscribe } = useFluxContext();

		const isActionFirst = typeIs(actionOrOptions, "string");
		const action = isActionFirst ? actionOrOptions : actionOrOptions.action;
		const options: Omit<UseCaptureOptions<Actions, A, Handle>, "action"> = isActionFirst
			? maybeOptions
			: actionOrOptions;
		const { enabled: isEnabled = true, handle = defaultHandle } = options;

		const readRegistration = useMemo(() => {
			return () => (hasInput(core, handle) ? core.getState(handle) : undefined);
		}, [core, handle]);
		const state = useSyncExternalStore(subscribe, readRegistration);

		const target = useMemo<Target>(() => {
			return { action, core, handle, neutralValue: core.getNeutralValue(action), state };
		}, [core, handle, action, state]);

		const holdRef = useRef<CaptureHold<Target> | undefined>(undefined);
		const reads = useMemo(
			() => createTokenReads({ holdRef, isEnabled, target }),
			[target, isEnabled],
		);

		useEffect(() => {
			const hold = isEnabled ? acquireHold(target, options) : undefined;
			if (hold === undefined) {
				return;
			}

			holdRef.current = hold;

			return () => {
				releaseHold(hold);
			};
		}, [target, isEnabled]);

		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the reads are those of every action type
		return reads as unknown as CaptureToken<Actions, A>;
	}

	return useCapture;
}

export function createUseCaptureAction(
	useFluxContext: () => Pick<
		FluxContextValue<ActionMap, string, number>,
		"getVersion" | "subscribe"
	>,
): FluxUseCaptureAction {
	function useCaptureAction<Token extends CaptureTokenLike, R>(
		token: Token,
		selector: (token: Token) => R,
	): R {
		const { getVersion, subscribe } = useFluxContext();
		const read = useMemo(() => () => selector(token), [token, selector]);

		return useSyncExternalStore(subscribe, useVersionedSnapshot(getVersion, read));
	}

	return useCaptureAction;
}

function acquireHold<Actions extends ActionMap, Contexts extends string, Handle extends number>(
	target: CaptureTarget<Actions, Contexts, Handle>,
	options: CaptureOptions,
): CaptureHold<CaptureTarget<Actions, Contexts, Handle>> | undefined {
	const { action, core, handle, state } = target;
	if (state === undefined) {
		return undefined;
	}

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the token has the reads of every action type
	const token = state.capture(action, options) as unknown as CaptureReads;
	return {
		isCurrent: () => {
			return core.getHandleStatus(handle) === "registered" && core.getState(handle) === state;
		},
		isReleased: false,
		target,
		token,
	};
}

function releaseHold(hold: CaptureHold<unknown>): void {
	hold.isReleased = true;
	hold.token.release();
}

function createTokenReads<Target extends { readonly neutralValue: CaptureValue }>({
	holdRef,
	isEnabled,
	target,
}: TokenScope<Target>): CaptureReads {
	function findHold(): CaptureHold<Target> | undefined {
		const hold = holdRef.current;
		return hold?.target === target && hold.isCurrent() ? hold : undefined;
	}

	function findLiveHold(): CaptureHold<Target> | undefined {
		const hold = findHold();
		return isEnabled && hold?.isReleased === false ? hold : undefined;
	}

	return {
		axis1d(): number {
			return findLiveHold()?.token.axis1d() ?? 0;
		},
		axis3d(): Vector3 {
			return findLiveHold()?.token.axis3d() ?? Vector3.zero;
		},
		axisBecameActive(): boolean {
			return findLiveHold()?.token.axisBecameActive() ?? false;
		},
		axisBecameInactive(): boolean {
			return findLiveHold()?.token.axisBecameInactive() ?? false;
		},
		canceled(): boolean {
			return findHold()?.token.canceled() ?? false;
		},
		claim(): boolean {
			return findLiveHold()?.token.claim() ?? false;
		},
		currentDuration(): number {
			return findLiveHold()?.token.currentDuration() ?? 0;
		},
		direction2d(): Vector2 {
			return findLiveHold()?.token.direction2d() ?? Vector2.zero;
		},
		getValue(): CaptureValue {
			return findLiveHold()?.token.getValue() ?? target.neutralValue;
		},
		justPressed(): boolean {
			return findLiveHold()?.token.justPressed() ?? false;
		},
		justReleased(): boolean {
			return findLiveHold()?.token.justReleased() ?? false;
		},
		ongoing(): boolean {
			return findLiveHold()?.token.ongoing() ?? false;
		},
		position2d(): Vector2 {
			return findLiveHold()?.token.position2d() ?? Vector2.zero;
		},
		pressed(): boolean {
			return findLiveHold()?.token.pressed() ?? false;
		},
		previousDuration(): number {
			return findLiveHold()?.token.previousDuration() ?? 0;
		},
		release(): void {
			const hold = findLiveHold();
			if (hold !== undefined) {
				releaseHold(hold);
			}
		},
		triggered(): boolean {
			return findLiveHold()?.token.triggered() ?? false;
		},
	};
}
