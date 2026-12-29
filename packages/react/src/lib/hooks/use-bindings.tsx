import type { ActionMap, AllActions, BindingLike, InputHandle, InputPlatform } from "@rbxts/flux";
import { useMemo } from "@rbxts/react";

import { hasInput } from "../flux/has-input";
import type { FluxContextValue } from "../flux/source-types";
import { useCachedSnapshot } from "../store/snapshot";
import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * The action to read when `useBindings` gets a handle.
 *
 * @template Actions - The action map type.
 */
export interface UseBindingsOptions<Actions extends ActionMap> {
	/** The action whose bindings to read. */
	readonly action: AllActions<Actions>;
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
 * Give a handle, and then an object with the action and the platform, to read
 * that handle and not the one of the provider.
 *
 * @template Actions - The action map type.
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 * @example
 * ```tsx
 * const platform = useInputPlatform();
 * const [binding] = useBindings("jump", platform);
 * const boostBindings = useBindings(vehicle, { action: "boost", platform });
 * ```
 */
export interface FluxUseBindings<Actions extends ActionMap, Handle extends number = InputHandle> {
	(action: AllActions<Actions>, platform?: InputPlatform): ReadonlyArray<BindingLike>;
	(handle: Handle, options: UseBindingsOptions<Actions>): ReadonlyArray<BindingLike>;
}

interface BindingsRequest<Actions extends ActionMap> {
	readonly action?: AllActions<Actions>;
	readonly platform?: InputPlatform | undefined;
}

export function createUseBindings<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
>(
	useFluxContext: () => FluxContextValue<Actions, Contexts, Handle>,
): FluxUseBindings<Actions, Handle> {
	function useBindings(
		handleOrAction: AllActions<Actions> | Handle,
		platformOrOptions?: InputPlatform | UseBindingsOptions<Actions>,
	): ReadonlyArray<BindingLike> {
		const { core, handle: defaultHandle, subscribe } = useFluxContext();

		const isActionFirst = typeIs(handleOrAction, "string");
		const handle = isActionFirst ? defaultHandle : handleOrAction;
		const options: BindingsRequest<Actions> = typeIs(platformOrOptions, "table")
			? platformOrOptions
			: { platform: platformOrOptions };
		const action = isActionFirst ? handleOrAction : options.action;
		assert(action !== undefined, "useBindings requires an action");
		const { platform } = options;

		const readBindings = useMemo(() => {
			return () => {
				if (!hasInput(core, handle)) {
					return [];
				}

				return platform === undefined
					? core.getBindings(handle, { action })
					: core.getBindingsForPlatform(handle, { action, platform });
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
