import type { ActionMap, AllActions, InputHandle } from "@rbxts/flux";
import { useMemo } from "@rbxts/react";

import { hasInput } from "../flux/has-input";
import type { FluxContextValue } from "../flux/source-types";
import { useCachedSnapshot } from "../store/snapshot";
import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * The type of the `useActiveContext` hook. It takes a context name and tells
 * whether that context is active. No context is active for a handle that is not
 * registered. In development, the hook throws for a handle that was never
 * registered.
 *
 * Give a handle before the name to read that handle and not the one of the
 * provider.
 *
 * @template Contexts - Union of valid context name literals.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 */
export interface FluxUseActiveContext<
	Contexts extends string,
	Handle extends number = InputHandle,
> {
	(context: Contexts): boolean;
	(handle: Handle, context: Contexts): boolean;
}

/**
 * The config and the active state of a context.
 *
 * @template Actions - The action map type.
 */
export interface FluxInputContextInfo<Actions extends ActionMap> {
	/** The actions that the context binds. */
	readonly actions: ReadonlyArray<AllActions<Actions>>;
	/** Whether the context is active for the handle. */
	readonly isActive: boolean;
	/** The priority of the context. */
	readonly priority: number;
	/** Whether the context stops the input of the contexts below it. */
	readonly sink: boolean;
}

/**
 * The type of the `useInputContext` hook. It takes a context name and returns
 * the config and the active state of that context. The result is the same
 * object until the active state changes. No context is active for a handle that
 * is not registered. In development, the hook throws for a handle that was
 * never registered.
 *
 * Give a handle before the name to read that handle and not the one of the
 * provider.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 */
export interface FluxUseInputContext<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number = InputHandle,
> {
	(context: Contexts): FluxInputContextInfo<Actions>;
	(handle: Handle, context: Contexts): FluxInputContextInfo<Actions>;
}

interface TargetArguments<Contexts extends string, Handle extends number> {
	readonly defaultHandle: Handle;
	readonly handleOrContext: Contexts | Handle;
	readonly maybeContext: Contexts | undefined;
}

export function createUseActiveContext<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseActiveContext<Contexts, Handle> {
	function useActiveContext(
		handleOrContext: Contexts | Handle,
		maybeContext?: Contexts,
	): boolean {
		const { core, handle: defaultHandle, subscribe } = useFluxContext();
		const [handle, context] = resolveTarget({ defaultHandle, handleOrContext, maybeContext });

		const getActive = useMemo(
			() => () => hasInput(core, handle) && core.hasContext(handle, context),
			[core, handle, context],
		);

		return useSyncExternalStore(subscribe, getActive);
	}

	return useActiveContext;
}

export function createUseInputContext<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseInputContext<Actions, Contexts, Handle> {
	function useInputContext(
		handleOrContext: Contexts | Handle,
		maybeContext?: Contexts,
	): FluxInputContextInfo<Actions> {
		const { core, handle: defaultHandle, subscribe } = useFluxContext();
		const [handle, context] = resolveTarget({ defaultHandle, handleOrContext, maybeContext });

		const readInfo = useMemo(() => {
			const { actions, priority, sink: isSink } = core.getInertContextInfo(context);
			return () => {
				return {
					actions,
					isActive: hasInput(core, handle) && core.hasContext(handle, context),
					priority,
					sink: isSink,
				};
			};
		}, [core, handle, context]);

		return useSyncExternalStore(subscribe, useCachedSnapshot(readInfo, isSameInfo));
	}

	return useInputContext;
}

function resolveTarget<Contexts extends string, Handle extends number>({
	defaultHandle,
	handleOrContext,
	maybeContext,
}: TargetArguments<Contexts, Handle>): [Handle, Contexts] {
	if (typeIs(handleOrContext, "string")) {
		return [defaultHandle, handleOrContext];
	}

	assert(maybeContext !== undefined, "a context is required when a handle is provided");
	return [handleOrContext, maybeContext];
}

function isSameInfo<Actions extends ActionMap>(
	left: FluxInputContextInfo<Actions>,
	right: FluxInputContextInfo<Actions>,
): boolean {
	return left.actions === right.actions && left.isActive === right.isActive;
}
