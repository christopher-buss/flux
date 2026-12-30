import type { ActionMap, AllActions, BindingLike, InputHandle, InputPlatform } from "@rbxts/flux";
import { useMemo } from "@rbxts/react";

import { hasInput } from "../flux/has-input";
import type { FluxContextValue } from "../flux/source-types";
import { useCachedSnapshot } from "../store/snapshot";
import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * What `useBindings` reads.
 *
 * @template Actions - The action map type.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 */
export interface UseBindingsOptions<
	Actions extends ActionMap,
	Handle extends number = InputHandle,
> {
	/** The action whose bindings to read. */
	readonly action: AllActions<Actions>;
	/** The handle to read. The one of the provider when omitted. */
	readonly handle?: Handle;
	/** The platform to read. All platforms when omitted. */
	readonly platform?: InputPlatform;
}

/**
 * The type of the `useBindings` hook. It takes an action name and returns the
 * bindings of that action. The result is the same array until a binding
 * changes. It is empty while the handle is not registered. With `_G.__DEV__`
 * set to `true`, the hook throws for a handle that was never registered.
 *
 * Give a platform after the name to read only the bindings of that platform. A
 * key that the player put on a platform stays there, also when it belongs to a
 * different device.
 *
 * Give one object with the action and a handle to read that handle and not the
 * one of the provider. The object can also have the platform.
 *
 * @template Actions - The action map type.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 * @example
 * ```tsx
 * const platform = useInputPlatform();
 * const [binding] = useBindings("jump", platform);
 * const boostBindings = useBindings({ action: "boost", handle: vehicle, platform });
 * ```
 */
export interface FluxUseBindings<Actions extends ActionMap, Handle extends number = InputHandle> {
	(action: AllActions<Actions>, platform?: InputPlatform): ReadonlyArray<BindingLike>;
	(options: UseBindingsOptions<Actions, Handle>): ReadonlyArray<BindingLike>;
}

export function createUseBindings<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseBindings<Actions, Handle> {
	function useBindings(
		actionOrOptions: AllActions<Actions> | UseBindingsOptions<Actions, Handle>,
		maybePlatform?: InputPlatform,
	): ReadonlyArray<BindingLike> {
		const { core, handle: defaultHandle, subscribe } = useFluxContext();

		const options: UseBindingsOptions<Actions, Handle> = typeIs(actionOrOptions, "string")
			? { action: actionOrOptions }
			: actionOrOptions;
		const { action, handle = defaultHandle, platform = maybePlatform } = options;

		const readBindings = useMemo(() => {
			return () => {
				if (!hasInput(core, handle)) {
					return [];
				}

				return platform === undefined
					? core.getBindings({ action, handle })
					: core.getBindingsForPlatform({ action, handle, platform });
			};
		}, [core, handle, action, platform]);

		return useSyncExternalStore(subscribe, useCachedSnapshot(readBindings, hasSameBindings));
	}

	return useBindings;
}

function hasSameBindings(
	left: ReadonlyArray<BindingLike>,
	right: ReadonlyArray<BindingLike>,
): boolean {
	return left.size() === right.size() && left.every((binding, index) => binding === right[index]);
}
