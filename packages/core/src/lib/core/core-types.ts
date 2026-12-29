import type { Tagged } from "type-fest";

import type { ActionMap, AllActions } from "../actions/action-types";
import type { RebindPlatform } from "../bindings/binding-overrides";
import type { BindingForAction } from "../bindings/binding-types";
import type { InputPlatform } from "../bindings/classify";
import type { FluxCore } from "./flux-core";
import type { ActionValue } from "./state/value";

/**
 * What {@link FluxCore.getContextInfo} returns.
 * @template Actions - The action map type.
 */
export interface ContextInfo<Actions extends ActionMap> {
	/** The actions that the context binds. */
	readonly actions: ReadonlyArray<AllActions<Actions>>;
	/** Whether the context is active for the handle. */
	readonly active: boolean;
	/** The priority, or the engine default when the config has none. */
	readonly priority: number;
	/** Whether the context stops the input of the contexts below it. */
	readonly sink: boolean;
}

/**
 * Opaque handle identifying a registered input consumer.
 *
 * Flux operates on handles rather than players or entities. Integration layers
 * (ECS, React) map their own concepts to handles. {@link FluxCore.register}
 * makes one and {@link FluxCore.unregister} ends it.
 */
export type InputHandle = Tagged<number, "InputHandle">;

/**
 * The action whose bindings to read.
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 */
export interface GetBindingsOptions<Actions extends ActionMap, Contexts extends string> {
	/** The action to query. */
	readonly action: AllActions<Actions>;
	/** The context to read. All active contexts when omitted. */
	readonly context?: Contexts;
}

/**
 * The action and the platform whose bindings to read.
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 */
export interface GetPlatformBindingsOptions<
	Actions extends ActionMap,
	Contexts extends string,
> extends GetBindingsOptions<Actions, Contexts> {
	/** The platform to read. */
	readonly platform: InputPlatform;
}

/**
 * The new bindings of an action.
 * @template Actions - The action map type.
 * @template A - The action name.
 */
export interface RebindOptions<Actions extends ActionMap, A extends AllActions<Actions>> {
	/** The action to rebind. */
	readonly action: A;
	/** The new bindings, in the shape that the action's type accepts. */
	readonly bindings: ReadonlyArray<BindingForAction<Actions[A]["type"]>>;
}

/**
 * The new bindings of an action on one platform.
 * @template Actions - The action map type.
 * @template A - The action name.
 */
export interface RebindPlatformOptions<
	Actions extends ActionMap,
	A extends AllActions<Actions>,
> extends RebindOptions<Actions, A> {
	/** The platform whose bindings to replace. */
	readonly platform: RebindPlatform;
}

/**
 * The action and the platform whose binding override to remove.
 * @template Actions - The action map type.
 */
export interface ResetPlatformOptions<Actions extends ActionMap> {
	/** The action to reset. */
	readonly action: AllActions<Actions>;
	/** The platform to reset. */
	readonly platform: RebindPlatform;
}

/**
 * What an input consumer registers for, or subscribes to.
 * @template Contexts - Union of valid context name literals.
 */
export interface RegisterOptions<Contexts extends string> {
	/** The names of the contexts to activate. At least one is necessary. */
	readonly contexts: readonly [Contexts, ...ReadonlyArray<Contexts>];
	/**
	 * The instance that holds the InputContexts. Do not give one parent to two
	 * cores, because each core can use the instances that the other one made.
	 */
	readonly parent: Instance;
}

/**
 * The action value that {@link FluxCore.simulateAction} injects.
 * @template Actions - The action map type.
 * @template A - The action name.
 */
export interface SimulateActionOptions<Actions extends ActionMap, A extends AllActions<Actions>> {
	/** The action to simulate. */
	readonly action: A;
	/** The value to inject, matching the action's type. */
	readonly state: ActionValue<Actions, A>;
}

/**
 * What a source knows about a handle.
 *
 * A `"registered"` handle has input now. An `"ended"` handle has no input, and
 * it can be one that you unregistered. An `"unknown"` handle was never
 * registered here, so it can be a wrong one.
 */
export type HandleStatus = "ended" | "registered" | "unknown";
