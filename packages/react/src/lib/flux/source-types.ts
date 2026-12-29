import type {
	ActionMap,
	ActionState,
	ActionValue,
	AllActions,
	BindingLike,
	ContextInfo,
	FluxCore,
	GetBindingsOptions,
	GetPlatformBindingsOptions,
	HandleStatus,
} from "@rbxts/flux";

import type { Subscribe } from "../store/store-shim";

/**
 * What the hooks read from the value that a `FluxProvider` gets.
 *
 * A `FluxCore` is a source whose handle is an `InputHandle`. An integration,
 * such as one for an ECS, can be a source with a handle type of its own, so its
 * users never cast to `InputHandle`. Each method does the same as the method of
 * `FluxCore` with that name.
 *
 * A handle must be a number at run time: the hooks use its runtime type to tell
 * a handle from a context name or a selector.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 * @template Handle - The handle type of the source.
 */
export interface FluxSource<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
> {
	/**
	 * Returns the bindings of an action.
	 *
	 * @param handle - The handle of the consumer.
	 * @param options - The action to read.
	 * @returns The bindings of all platforms.
	 */
	getBindings(
		handle: Handle,
		options: Pick<GetBindingsOptions<Actions, Contexts>, "action">,
	): ReadonlyArray<BindingLike>;

	/**
	 * Returns the bindings of an action on one platform.
	 *
	 * @param handle - The handle of the consumer.
	 * @param options - The action and the platform to read.
	 * @returns The bindings of that platform.
	 */
	getBindingsForPlatform(
		handle: Handle,
		options: Pick<GetPlatformBindingsOptions<Actions, Contexts>, "action" | "platform">,
	): ReadonlyArray<BindingLike>;

	/**
	 * Tells what the source knows about a handle. The hooks call the methods
	 * that take a handle only while it is `"registered"`, and read an `"ended"`
	 * handle as no input. In development they throw for an `"unknown"` one.
	 *
	 * Give `"unknown"` only for a handle that was never `"registered"`.
	 *
	 * @param handle - The handle of the consumer.
	 * @returns The status of the handle now.
	 */
	getHandleStatus(handle: Handle): HandleStatus;

	/**
	 * Returns the config of a context, for a consumer with no input.
	 *
	 * @param context - The context name.
	 * @returns The same record as `FluxCore.getInertContextInfo`.
	 */
	getInertContextInfo(context: Contexts): ContextInfo<Actions>;

	/**
	 * Returns the action state of a consumer with no input. The hooks read it
	 * for a handle that is not registered.
	 *
	 * @returns An action state in which each read is inert.
	 */
	getInertState(): ActionState<Actions>;

	/**
	 * Returns the value that an inert read of an action gives.
	 *
	 * @template A - The action name.
	 * @param action - The action name.
	 * @returns The neutral value of the action type.
	 */
	getNeutralValue<A extends AllActions<Actions>>(action: A): ActionValue<Actions, A>;

	/**
	 * Returns the action state of a consumer.
	 *
	 * @param handle - The handle of the consumer.
	 * @returns The action state, the same object until the handle is unregistered.
	 */
	getState(handle: Handle): ActionState<Actions>;

	/**
	 * Tells whether a context is active for a consumer.
	 *
	 * @param handle - The handle of the consumer.
	 * @param context - The context name.
	 * @returns True if the context is active.
	 */
	hasContext(handle: Handle, context: Contexts): boolean;
}

/**
 * A {@link FluxSource} with any handle type. {@link FluxSourceHandle} gives the
 * real one.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 */
export type AnyFluxSource<Actions extends ActionMap, Contexts extends string> = FluxSource<
	Actions,
	Contexts,
	number
>;

/**
 * The public members of a `FluxCore`, and the source that a provider takes by
 * default. A plain object with these members is one too, such as a mock in a
 * test.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 */
export type FluxCoreSource<Actions extends ActionMap, Contexts extends string> = Pick<
	FluxCore<Actions, Contexts>,
	keyof FluxCore<Actions, Contexts>
>;

/**
 * The handle type of a {@link FluxSource}.
 *
 * @template Source - The source to read the handle type from.
 */
export type FluxSourceHandle<Source> = Source extends {
	hasContext(handle: infer Handle extends number, context: never): boolean;
}
	? Handle
	: never;

export interface FluxContextValue<
	Actions extends ActionMap,
	Contexts extends string,
	Handle extends number,
	Source extends FluxSource<Actions, Contexts, Handle> = FluxSource<Actions, Contexts, Handle>,
> {
	readonly core: Source;
	readonly getVersion: () => number;
	readonly handle: Handle;
	readonly subscribe: Subscribe;
}
