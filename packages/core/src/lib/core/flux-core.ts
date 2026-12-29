import type { ActionMap, AllActions } from "../actions/action-types";
import type { BindingOrigin, BindingState, RebindPlatform } from "../bindings/binding-overrides";
import type { BindingLike, TypedBindings } from "../bindings/binding-types";
import {
	freezeContextBindings,
	getContextConfig,
	getContextPriority,
	listContextActions,
} from "../contexts/context-config";
import type { ContextConfig } from "../contexts/define";
import { assertValidContexts } from "./assert-valid-contexts";
import type {
	ContextInfo,
	GetBindingsOptions,
	GetPlatformBindingsOptions,
	HandleStatus,
	InputHandle,
	RebindOptions,
	RebindPlatformOptions,
	RegisterOptions,
	ResetPlatformOptions,
	SimulateActionOptions,
} from "./core-types";
import type { HandleBindings } from "./handles/handle-bindings";
import { HandleRegistry } from "./handles/handle-registry";
import { SecondCoreDetector } from "./second-core-detector";
import { createInertState } from "./state/action-state";
import type { ActionState } from "./state/action-state-types";
import type { ActionValue } from "./state/value";
import { getNeutralValue } from "./state/value";

const CALLER_LEVEL = 3;

const secondCoreDetector = new SecondCoreDetector();

/**
 * How input state goes from the client to the server.
 *
 * - `"remote"`: through RemoteEvents.
 * - `"native"`: the server reads the input of the client itself (server
 *   authority).
 */
export type ReplicationTransport = "native" | "remote";

/** How a core replicates input state between client and server. */
export interface ReplicationConfig {
	/** The transport that carries the input state. */
	readonly transport: ReplicationTransport;
}

/**
 * Options for creating a Flux core instance.
 * @template T - The action map type.
 * @template C - The context configuration record type.
 */
export interface FluxCoreOptions<T extends ActionMap, C extends Record<string, ContextConfig>> {
	/** The action map defining available actions and their types. */
	readonly actions: T;
	/** Context configurations with validated bindings per action type. */
	readonly contexts: C & ValidatedContexts<T, C>;
	/**
	 * Enables debug warnings and `debugCaptures`. Requires `_G.__DEV__` to
	 * also be `true`. When `_G.__DEV__` is `false`, debug code paths become
	 * dead code that code transformation tools can remove.
	 * @default false
	 */
	readonly debug?: boolean;
	/**
	 * Called when an InputAction of a subscribed handle has not replicated
	 * within the timeout. Only invoked when `debug` is `true`. Defaults to
	 * `warn()`.
	 * @internal
	 */
	readonly onReplicationTimeout?: (message: string) => void;
	/**
	 * How input state replicates. With the `"native"` transport, a subscribed
	 * handle cannot add a context. It has no other effect now.
	 */
	readonly replication?: ReplicationConfig;
}

/**
 * Validates that each context's bindings use the correct binding shape for each action type.
 * @template T - The action map type.
 * @template C - The context configuration record type.
 */
type ValidatedContexts<T extends ActionMap, C extends Record<string, ContextConfig>> = Readonly<
	Record<keyof C, Readonly<Record<"bindings", TypedBindings<T>>>>
>;

/**
 * Registers input consumers and updates their action state each frame.
 *
 * Manages input consumers via opaque handles, context switching, and
 * per-frame state queries.
 *
 * The constructor throws when a context names an action that is not in the
 * action map, and when a binding has no input source, an unknown key or a value
 * of the wrong type.
 *
 * @template Actions - The action map defining available input actions.
 * @template Contexts - Union of valid context name literals.
 * @example
 *
 * ```ts
 * const core = new FluxCore({ actions, contexts });
 * const handle = core.register({ contexts: ["gameplay"], parent: player });
 *
 * RunService.PreSimulation.Connect((deltaTime) => {
 * 	core.update(deltaTime);
 * 	if (core.getState(handle).justPressed("jump")) {
 * 		jump();
 * 	}
 * });
 * ```
 */
export class FluxCore<Actions extends ActionMap = ActionMap, Contexts extends string = string> {
	private readonly actions: Actions;
	private readonly contexts: Record<string, ContextConfig>;
	private readonly handles: HandleRegistry<Actions, Contexts>;
	private readonly use = _G.__DEV__
		? secondCoreDetector.add(debug.traceback("", CALLER_LEVEL))
		: undefined;

	constructor({
		actions,
		contexts,
		debug: isDebug,
		onReplicationTimeout = warn,
		replication,
	}: FluxCoreOptions<Actions, Record<Contexts, ContextConfig>>) {
		assertValidContexts({ actions, contexts });
		this.actions = actions;
		this.contexts = contexts;
		freezeContextBindings(contexts);
		this.handles = new HandleRegistry({
			actions,
			contexts,
			isDebug: _G.__DEV__ && isDebug === true,
			isNativeReplication: replication?.transport === "native",
			onReplicationTimeout,
		});
	}

	/**
	 * Activates a context for the given handle.
	 *
	 * The handle uses the input instances of the context that are below its
	 * parent, and makes the ones that are missing. It does not use an
	 * instance that another handle of this core made. A subscribed handle makes
	 * a context only when there is none to use. An instance that arrives later
	 * takes the place of the one that flux made.
	 *
	 * @param handle - The input consumer handle.
	 * @param context - The context name to activate.
	 * @returns A cancel function that stops the search for instances of this
	 *   context that arrive later. It does not remove the context.
	 * @throws If the context name is unknown.
	 * @throws If the context is already active for this handle.
	 * @throws If the handle is subscribed and the core uses the `"native"`
	 *   replication transport.
	 */
	public addContext(handle: InputHandle, context: Contexts): () => void {
		return this.handles.get(handle).addContext(context);
	}

	/**
	 * Tears down the core instance and releases all resources.
	 */
	public destroy(): void {
		if (this.use !== undefined) {
			this.use.isDestroyed = true;
		}

		this.handles.clear();
	}

	/**
	 * Returns the bindings that apply now for every action.
	 * @param handle - The input consumer handle.
	 * @param context - The context to read. All active contexts when omitted.
	 * @returns A record with the bindings of every action name.
	 * @throws If the context name is unknown.
	 */
	public getAllBindings(
		handle: InputHandle,
		context?: Contexts,
	): Record<AllActions<Actions>, ReadonlyArray<BindingLike>> {
		return this.handles.get(handle).bindings.getAll(context);
	}

	/**
	 * Tells where the bindings of an action on one platform come from.
	 *
	 * An empty result of {@link FluxCore.getBindingsForPlatform} does not show
	 * whether the player removed the bindings or the context does not have the
	 * action. This read does.
	 *
	 * A named context that does not declare the action gives `"undeclared"`,
	 * also when the player rebound the action, because the override does not
	 * apply there. With no named context the override wins.
	 *
	 * @param handle - The input consumer handle.
	 * @param options - The action, the platform and the context to read.
	 * @returns The origin of the bindings.
	 * @throws If the context name is unknown.
	 * @example
	 * ```ts
	 * core.rebindForPlatform(handle, { action: "jump", bindings: [], platform: "gamepad" });
	 * core.getBindingOrigin(handle, { action: "jump", platform: "gamepad" }); // "override"
	 * core.getBindingOrigin(handle, { action: "jump", platform: "keyboard" }); // "default"
	 * ```
	 */
	public getBindingOrigin(
		handle: InputHandle,
		options: GetPlatformBindingsOptions<Actions, Contexts>,
	): BindingOrigin {
		return this.handles.get(handle).bindings.getOrigin(options, options.context);
	}

	/**
	 * Returns the bindings that apply now for an action.
	 *
	 * An override of the player replaces the bindings that the code declares
	 * for the same platform.
	 *
	 * @param handle - The input consumer handle.
	 * @param options - The action and the context to read.
	 * @returns The bindings, by platform: keyboard, gamepad, then touch, when the
	 *   action has an override. Otherwise in the order of the code.
	 * @throws If the context name is unknown.
	 */
	public getBindings(
		handle: InputHandle,
		{ action, context }: GetBindingsOptions<Actions, Contexts>,
	): ReadonlyArray<BindingLike> {
		return this.handles.get(handle).bindings.get(action, context);
	}

	/**
	 * Returns the bindings that apply now for an action on one platform.
	 *
	 * This is not a filter on {@link FluxCore.getBindings}: a gamepad key that
	 * the player put on the keyboard platform is in the result for
	 * `"keyboard"`.
	 *
	 * @param handle - The input consumer handle.
	 * @param options - The action, the platform and the context to read.
	 * @returns The bindings of that platform.
	 * @throws If the context name is unknown.
	 */
	public getBindingsForPlatform(
		handle: InputHandle,
		options: GetPlatformBindingsOptions<Actions, Contexts>,
	): ReadonlyArray<BindingLike> {
		return this.handles.get(handle).bindings.getForPlatform(options, options.context);
	}

	/**
	 * Returns info about a context for the given handle.
	 *
	 * Combines static context config (priority, sink, declared actions) with
	 * the per-handle active state. `priority` and `sink` fall back to engine
	 * defaults when not specified in the context config. `actions` is the set
	 * of actions declared in the context's bindings. A rebind does not change
	 * it.
	 *
	 * @param handle - The input consumer handle.
	 * @param context - The context name to query.
	 * @returns Context info record with `active`, `priority`, `sink`, and `actions`.
	 * @throws If the context name is unknown.
	 * @throws If the handle is not registered.
	 * @example
	 * ```ts
	 * const info = core.getContextInfo(handle, "menu");
	 * if (info.active) print(`menu priority: ${info.priority}`);
	 * ```
	 */
	public getContextInfo(handle: InputHandle, context: Contexts): ContextInfo<Actions> {
		return {
			...this.getInertContextInfo(context),
			active: this.hasContext(handle, context),
		};
	}

	/**
	 * Returns the list of active contexts for the given handle.
	 * @param handle - The input consumer handle.
	 * @returns Read-only array of active context names.
	 */
	public getContexts(handle: InputHandle): ReadonlyArray<Contexts> {
		return this.handles.get(handle).activeContexts.list();
	}

	/**
	 * Tells whether a handle has input now, had input before, or is not a
	 * handle of this core.
	 *
	 * A handle of a different core can have the same number as one of this
	 * core. It then gets the status of that one.
	 *
	 * After you give a handle of your own to `registerAs` or `subscribeAs`, the
	 * core gives `"ended"` for every handle that is not registered, because it
	 * does not know your other handles.
	 *
	 * @param handle - The input consumer handle.
	 * @returns The status of the handle now.
	 */
	public getHandleStatus(handle: InputHandle): HandleStatus {
		return this.handles.getStatus(handle);
	}

	/**
	 * Returns the info that {@link FluxCore.getContextInfo} gives while the
	 * context is not active.
	 *
	 * No handle is taken, so you can read the config of a context for a
	 * consumer that is not registered.
	 *
	 * @param context - The context name to query.
	 * @returns Context info record whose `active` is false.
	 * @throws If the context name is unknown.
	 */
	public getInertContextInfo(context: Contexts): ContextInfo<Actions> {
		const config = getContextConfig(this.contexts, context);
		return {
			actions: listContextActions(this.actions, config),
			active: false,
			priority: getContextPriority(config),
			sink: config.sink === true,
		};
	}

	/**
	 * Returns the action state of a consumer that has no input.
	 *
	 * Each read is inert, and no action is enabled or available. Use it in
	 * place of {@link FluxCore.getState} for a handle that is not registered.
	 *
	 * @returns A new state. A claim or a capture on it changes no other state.
	 * @example
	 * ```ts
	 * const hasInput = core.getHandleStatus(handle) === "registered";
	 * const input = hasInput ? core.getState(handle) : core.getInertState();
	 * ```
	 */
	public getInertState(): ActionState<Actions> {
		return createInertState(this.actions);
	}

	/**
	 * Returns the value an inert read of the action reports.
	 *
	 * The neutral value belongs to the action's declared type, not to any
	 * handle, so no handle is taken: `false` for `Bool`, `0` for
	 * `Direction1D`, `Vector2.zero` for `Direction2D` and `ViewportPosition`,
	 * `Vector3.zero` for `Direction3D`.
	 *
	 * @template A - The action name, narrowing the returned value type.
	 * @param action - The action to resolve.
	 * @returns The action type's neutral value.
	 * @throws If the action is not declared.
	 * @example
	 * ```ts
	 * core.getNeutralValue("jump"); // false
	 * core.getNeutralValue("move"); // Vector2.zero
	 * ```
	 */
	public getNeutralValue<A extends AllActions<Actions>>(action: A): ActionValue<Actions, A> {
		const config = this.actions[action];
		assert(config, `unknown action: ${action}`);
		return getNeutralValue<Actions[A]["type"]>(config.type);
	}

	/**
	 * Returns the action state query interface for the given handle.
	 * @param handle - The input consumer handle.
	 * @returns The typed action state for querying input.
	 * @throws If the handle is not registered.
	 */
	public getState(handle: InputHandle): ActionState<Actions> {
		return this.handles.get(handle).state;
	}

	/**
	 * Checks whether a context is active for the given handle.
	 * @param handle - The input consumer handle.
	 * @param context - The context name to check.
	 * @returns True if the context is active.
	 */
	public hasContext(handle: InputHandle, context: Contexts): boolean {
		return this.handles.get(handle).activeContexts.has(context);
	}

	/**
	 * Loads binding overrides that {@link FluxCore.serializeBindings} gave.
	 *
	 * The new state replaces every override of the handle. An action or a
	 * platform that is not in the data gets the bindings that the code
	 * declares. An action that the core does not know is dropped.
	 *
	 * @param handle - The input consumer handle.
	 * @param data - The binding state to load.
	 * @throws If a binding has no input source, an unknown key or a value of the
	 *   wrong type. The handle then does not change.
	 * @throws If the handle is subscribed.
	 */
	public loadBindings(handle: InputHandle, data: BindingState<Actions>): void {
		this.getOwnedBindings(handle).load(data);
	}

	/**
	 * Replaces the bindings of an action on every platform.
	 *
	 * The new bindings apply in each context that declares the action, also in
	 * one that starts later. A platform with no new binding becomes unbound.
	 * Use {@link FluxCore.rebindForPlatform} to change one platform only.
	 *
	 * @template A - The action name.
	 * @param handle - The input consumer handle.
	 * @param options - The action to rebind, and its new bindings.
	 * @throws If the action is not declared.
	 * @throws If a binding has no input source, an unknown key or a value of the
	 *   wrong type. The handle then does not change.
	 * @throws If the handle is subscribed.
	 */
	public rebind<A extends AllActions<Actions>>(
		handle: InputHandle,
		{ action, bindings }: RebindOptions<Actions, A>,
	): void {
		this.getOwnedBindings(handle).rebind(action, bindings);
	}

	/**
	 * Replaces every binding override of the handle, as
	 * {@link FluxCore.loadBindings} does.
	 *
	 * @param handle - The input consumer handle.
	 * @param bindings - The complete binding state to apply.
	 * @throws If a binding has no input source, an unknown key or a value of the
	 *   wrong type. The handle then does not change.
	 * @throws If the handle is subscribed.
	 */
	public rebindAll(handle: InputHandle, bindings: BindingState<Actions>): void {
		this.getOwnedBindings(handle).load(bindings);
	}

	/**
	 * Replaces the bindings of an action on one platform.
	 *
	 * The other platforms do not change. One that the player did not change
	 * still uses the bindings that the code declares, so it gets a new default
	 * from a later version of the game. An empty array unbinds the platform.
	 *
	 * @template A - The action name.
	 * @param handle - The input consumer handle.
	 * @param options - The action to rebind, the platform, and its new bindings.
	 * @throws If the action is not declared.
	 * @throws If a binding has no input source, an unknown key or a value of the
	 *   wrong type. The handle then does not change.
	 * @throws If the handle is subscribed.
	 * @example
	 * ```ts
	 * core.rebindForPlatform(handle, {
	 * 	action: "jump",
	 * 	bindings: [Enum.KeyCode.ButtonY],
	 * 	platform: "gamepad",
	 * });
	 * ```
	 */
	public rebindForPlatform<A extends AllActions<Actions>>(
		handle: InputHandle,
		options: RebindPlatformOptions<Actions, A>,
	): void {
		this.getOwnedBindings(handle).rebindForPlatform(options, options.bindings);
	}

	/**
	 * Registers a new input consumer, creating IAS instances under the parent.
	 *
	 * No other handle of this core uses these instances, also when it has the
	 * same parent.
	 *
	 * @param options - The contexts to activate, and the parent of the instances.
	 * @returns An opaque handle identifying the consumer.
	 */
	public register(options: RegisterOptions<Contexts>): InputHandle {
		const handle = this.handles.allocate();
		this.registerAs(handle, options);
		return handle;
	}

	/**
	 * Registers a new input consumer using an externally-provided handle.
	 *
	 * Use when the caller manages handle identity (e.g., ECS entity IDs).
	 *
	 * @param handle - The externally-provided handle to register under.
	 * @param options - The contexts to activate, and the parent of the instances.
	 * @throws If handle is already registered.
	 */
	public registerAs(handle: InputHandle, { contexts, parent }: RegisterOptions<Contexts>): void {
		this.handles.register(handle, { contextNames: contexts, parent });
	}

	/**
	 * Deactivates a context for the given handle.
	 * @param handle - The input consumer handle.
	 * @param context - The context name to deactivate.
	 * @throws If the context is not active for this handle.
	 */
	public removeContext(handle: InputHandle, context: Contexts): void {
		getContextConfig(this.contexts, context);
		this.handles.get(handle).removeContext(context);
	}

	/**
	 * Removes every binding override of the handle.
	 * @param handle - The input consumer handle.
	 * @throws If the handle is subscribed.
	 */
	public resetAllBindings(handle: InputHandle): void {
		this.getOwnedBindings(handle).resetAll();
	}

	/**
	 * Removes the binding overrides of every action on one platform. The other
	 * platforms do not change.
	 * @param handle - The input consumer handle.
	 * @param platform - The platform to reset.
	 * @throws If the handle is subscribed.
	 */
	public resetAllBindingsForPlatform(handle: InputHandle, platform: RebindPlatform): void {
		this.getOwnedBindings(handle).resetAllForPlatform(platform);
	}

	/**
	 * Removes the binding overrides of one action.
	 * @param handle - The input consumer handle.
	 * @param action - The action to reset.
	 * @throws If the handle is subscribed.
	 */
	public resetBindings(handle: InputHandle, action: AllActions<Actions>): void {
		this.getOwnedBindings(handle).reset(action);
	}

	/**
	 * Removes the binding override of one action on one platform. The other
	 * platforms do not change.
	 * @param handle - The input consumer handle.
	 * @param options - The action and the platform to reset.
	 * @throws If the handle is subscribed.
	 */
	public resetBindingsForPlatform(
		handle: InputHandle,
		options: ResetPlatformOptions<Actions>,
	): void {
		this.getOwnedBindings(handle).resetForPlatform(options);
	}

	/**
	 * Returns the binding overrides of the handle, to save them.
	 *
	 * The result holds only the actions and platforms that the player changed.
	 * An empty array means that the player unbound the platform. Give the
	 * result to {@link FluxCore.loadBindings} to apply it again.
	 *
	 * @param handle - The input consumer handle.
	 * @returns The overrides by action name and platform.
	 * @throws If the handle is subscribed.
	 */
	public serializeBindings(handle: InputHandle): BindingState<Actions> {
		return this.getOwnedBindings(handle).serialize();
	}

	/**
	 * Injects a synthetic action value for testing or replay.
	 * @template A - The action name.
	 * @param handle - The input consumer handle.
	 * @param options - The action to simulate, and the value to inject.
	 */
	public simulateAction<A extends AllActions<Actions>>(
		handle: InputHandle,
		{ action, state }: SimulateActionOptions<Actions, A>,
	): void {
		this.handles.get(handle).simulateAction(action, state);
	}

	/**
	 * Subscribes to server-created IAS instances under the parent. It does not
	 * use instances that this core made.
	 *
	 * Uses the contexts and actions that exist now and the ones that arrive later.
	 * @param options - The contexts to subscribe to, and the parent of the
	 *   instances that the server created.
	 * @returns A tuple of the handle and a cancel function that stops the search
	 * for contexts and actions that arrive later.
	 * @throws If this core has a live subscribed handle with the same parent. Share
	 *   that handle, or give each handle of the server its own Folder.
	 */
	public subscribe(options: RegisterOptions<Contexts>): [InputHandle, () => void] {
		const handle = this.handles.allocate();
		return [handle, this.subscribeAs(handle, options)];
	}

	/**
	 * Subscribes to server-created IAS instances using an externally-provided
	 * handle.
	 *
	 * @param handle - The externally-provided handle to register under.
	 * @param options - The contexts to subscribe to, and the parent of the
	 *   instances that the server created.
	 * @returns A cancel function that stops the search for contexts and actions
	 * that arrive later.
	 * @throws If handle is already registered.
	 * @throws If this core has a live subscribed handle with the same parent. Share
	 *   that handle, or give each handle of the server its own Folder.
	 */
	public subscribeAs(
		handle: InputHandle,
		{ contexts, parent }: RegisterOptions<Contexts>,
	): () => void {
		return this.handles.subscribe(handle, { contextNames: contexts, parent });
	}

	/**
	 * Unregisters an input consumer, releasing its handle.
	 * @param handle - The handle to invalidate.
	 */
	public unregister(handle: InputHandle): void {
		this.handles.remove(handle);
	}

	/**
	 * Advances the input system by one frame.
	 * @param deltaTime - Time elapsed since last frame in seconds.
	 */
	public update(deltaTime: number): void {
		if (this.use !== undefined) {
			secondCoreDetector.update(this.use);
		}

		this.handles.update(deltaTime);
	}

	private getOwnedBindings(handle: InputHandle): HandleBindings<Actions> {
		return this.handles.get(handle).getOwnedBindings();
	}
}
