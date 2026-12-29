import type { ActionMap, ActionState, InputHandle } from "@rbxts/flux";
import { useMemo } from "@rbxts/react";

import { hasInput } from "../flux/has-input";
import type { FluxContextValue, FluxSource } from "../flux/source-types";
import { useVersionedSnapshot } from "../store/snapshot";
import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * The type of the `useAction` hook. It takes a selector, which gets a value
 * from the action state, and returns that value.
 *
 * Give a handle before the selector to read that handle and not the one of the
 * provider. The selector gets a state with no input while the handle is not
 * registered. In development, the hook throws for a handle that was never
 * registered.
 *
 * @template Actions - The action map type.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 * @example
 * ```tsx
 * const isJumping = useAction((state) => state.pressed("jump"));
 * const isBoosting = useAction(vehicle, (state) => state.pressed("boost"));
 * ```
 */
export interface FluxUseAction<Actions extends ActionMap, Handle extends number = InputHandle> {
	<R>(selector: (state: ActionState<Actions>) => R): R;
	<R>(handle: Handle, selector: (state: ActionState<Actions>) => R): R;
}

export function createUseAction<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseAction<Actions, Handle> {
	function useAction<R>(
		handleOrSelector: ((state: ActionState<Actions>) => R) | Handle,
		maybeSelector?: (state: ActionState<Actions>) => R,
	): R {
		const { core, getVersion, handle: defaultHandle, subscribe } = useFluxContext();

		const isSelectorFirst = typeIs(handleOrSelector, "function");
		const handle = isSelectorFirst ? defaultHandle : handleOrSelector;
		const selector = isSelectorFirst ? handleOrSelector : maybeSelector;
		assert(selector !== undefined, "useAction requires a selector");

		const readInert = useMemo(() => createInertReader(core), [core]);
		const read = useMemo(() => {
			return () => selector(hasInput(core, handle) ? core.getState(handle) : readInert());
		}, [core, handle, readInert, selector]);

		return useSyncExternalStore(subscribe, useVersionedSnapshot(getVersion, read));
	}

	return useAction;
}

function createInertReader<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(core: FluxSource<Actions, Contexts, Handle>): () => ActionState<Actions> {
	let state: ActionState<Actions> | undefined;

	return () => {
		state ??= core.getInertState();
		return state;
	};
}
