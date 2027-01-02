import type {
	ActionMap,
	ActionState,
	ActionValue,
	AllActions,
	BindingLike,
	BindingOrigin,
	BindingState,
	ContextConfig,
	ContextInfo,
	FluxCoreOptions,
	GetBindingsOptions,
	GetPlatformBindingsOptions,
	HandleStatus,
	InputHandle,
	RebindOptions,
	RebindPlatform,
	RebindPlatformOptions,
	RegisterAsOptions,
	ResetPlatformOptions,
	SimulateActionOptions,
} from "@rbxts/flux";
import { FluxCore } from "@rbxts/flux";
import type { Entity, Tag, World } from "@rbxts/jecs";
import { ECS_ID } from "@rbxts/jecs";

/**
 * Options for creating a FluxJecs instance.
 * @template T - The action map type.
 * @template C - The context configuration record type.
 */
export interface FluxJecsOptions<
	T extends ActionMap,
	C extends Record<string, ContextConfig>,
> extends FluxCoreOptions<T, C> {
	/**
	 * The component that holds the action state of an entity. A new component
	 * of the world when omitted.
	 *
	 * @remarks
	 * Set an `OnRemove` hook on it before you make the instance. A hook that
	 * you set later replaces the listener that releases deleted entities.
	 */
	readonly actionStateComponent?: Entity<ActionState<T>>;
}

/**
 * A Flux core whose input consumers are the entities of a Jecs world.
 *
 * It makes one tag in the world for each context, and one component for the
 * action state when the options have none. Each registered entity has the
 * component and the tag of each active context, so a system can query them.
 *
 * An entity stays registered until you unregister it, delete it from the
 * world, or remove its action state component.
 *
 * @template T - The action map type.
 * @template C - The context configuration record type.
 * @example
 *
 * ```ts
 * const flux = new FluxJecs(world, { actions, contexts });
 * flux.register({ contexts: ["gameplay"], handle: entity, parent: player });
 *
 * RunService.PreSimulation.Connect((deltaTime) => {
 * 	flux.update(deltaTime);
 * 	for (const [entity, input] of world.query(flux.ActionState)) {
 * 		if (input.justPressed("jump")) {
 * 			jump(entity);
 * 		}
 * 	}
 * });
 * ```
 */
export class FluxJecs<
	T extends ActionMap = ActionMap,
	C extends Record<string, ContextConfig> = Record<string, ContextConfig>,
> {
	private readonly entities = new Set<Entity>();
	private readonly lastRegistered = new Map<number, Entity>();
	private readonly staleTagged = new Set<Entity>();

	private disconnectRemoved: (() => void) | undefined;

	/** The component that holds the action state of an entity. */
	public readonly ActionState: Entity<ActionState<T>>;
	/** The tag of each context, by context name. */
	public readonly contexts: Readonly<Record<keyof C & string, Tag>>;
	/**
	 * The Flux core below this instance.
	 *
	 * @remarks
	 * A change that you make directly on the core does not change the
	 * components and tags of the world. Use the methods of FluxJecs to keep
	 * them the same.
	 */
	public readonly core: FluxCore<T, keyof C & string>;

	constructor(
		private readonly world: World,
		options: FluxJecsOptions<T, C>,
	) {
		this.core = new FluxCore(options);
		this.ActionState = options.actionStateComponent ?? world.component<ActionState<T>>();
		this.contexts = createContextTags(world, options.contexts);
		this.disconnectRemoved = world.removed(this.ActionState, (entity) => {
			this.releaseRemoved(entity);
		});
	}

	/**
	 * Activates a context for the given entity and adds its tag.
	 *
	 * @param entity - The entity to add the context to.
	 * @param context - The context name to activate.
	 * @returns A cancel function that stops the search for instances of this
	 *   context that arrive later. It does not remove the context.
	 * @throws If the context is already active for this entity.
	 * @see FluxCore.addContext
	 */
	public addContext(entity: Entity, context: keyof C & string): () => void {
		const cancel = this.core.addContext(toHandle(entity), context);
		this.world.add(entity, this.contexts[context]);
		return cancel;
	}

	/**
	 * Unregisters every entity, and removes the action state and the context
	 * tags from each one. Do not use the instance after this: it no longer sees
	 * an entity that you delete.
	 */
	public destroy(): void {
		this.disconnectRemoved?.();
		this.disconnectRemoved = undefined;
		for (const entity of this.entities) {
			this.removeInput(entity);
		}

		this.removeStaleTags();
		this.entities.clear();
		this.core.destroy();
	}

	/**
	 * Returns the bindings that apply now for every action.
	 *
	 * @param entity - The entity to query.
	 * @param context - The context to read. All active contexts when omitted.
	 * @returns A record with the bindings of every action name.
	 * @see FluxCore.getAllBindings
	 */
	public getAllBindings(
		entity: Entity,
		context?: keyof C & string,
	): Record<AllActions<T>, ReadonlyArray<BindingLike>> {
		return this.core.getAllBindings(toHandle(entity), context);
	}

	/**
	 * Tells where the bindings of an action on one platform come from.
	 *
	 * @param options - The entity, the action, the platform and the context to
	 *   read.
	 * @returns `"undeclared"`, `"override"`, or `"default"`.
	 * @see FluxCore.getBindingOrigin
	 */
	public getBindingOrigin(
		options: GetPlatformBindingsOptions<T, keyof C & string, Entity>,
	): BindingOrigin {
		return this.core.getBindingOrigin(toCoreOptions(options));
	}

	/**
	 * Returns the bindings that apply now for an action.
	 *
	 * @param options - The entity, the action and the context to read.
	 * @returns The bindings of the action.
	 * @see FluxCore.getBindings
	 */
	public getBindings(
		options: GetBindingsOptions<T, keyof C & string, Entity>,
	): ReadonlyArray<BindingLike> {
		return this.core.getBindings(toCoreOptions(options));
	}

	/**
	 * Returns the bindings that apply now for an action on one platform.
	 *
	 * @param options - The entity, the action, the platform and the context to
	 *   read.
	 * @returns The bindings of that platform.
	 * @see FluxCore.getBindingsForPlatform
	 */
	public getBindingsForPlatform(
		options: GetPlatformBindingsOptions<T, keyof C & string, Entity>,
	): ReadonlyArray<BindingLike> {
		return this.core.getBindingsForPlatform(toCoreOptions(options));
	}

	/**
	 * Returns info about a context for the given entity.
	 *
	 * @param entity - The entity to query.
	 * @param context - The context name to query.
	 * @returns Context info record with `active`, `priority`, `sink`, and `actions`.
	 * @see FluxCore.getContextInfo
	 */
	public getContextInfo(entity: Entity, context: keyof C & string): ContextInfo<T> {
		return this.core.getContextInfo(toHandle(entity), context);
	}

	/**
	 * Returns the active contexts of the given entity.
	 *
	 * @param entity - The entity to query.
	 * @returns Read-only array of active context names.
	 */
	public getContexts(entity: Entity): ReadonlyArray<keyof C & string> {
		return this.core.getContexts(toHandle(entity));
	}

	/**
	 * Tells whether an entity has input now, had input before, or was never
	 * registered.
	 *
	 * A deleted entity gives `"ended"`, also when a new entity has its ID. An
	 * entity that is alive gives `"unknown"` until you register it.
	 *
	 * @param entity - The entity to check.
	 * @returns The status of the entity now.
	 */
	public getHandleStatus(entity: Entity): HandleStatus {
		if (this.core.getHandleStatus(toHandle(entity)) === "registered") {
			return "registered";
		}

		const didEnd =
			this.lastRegistered.get(ECS_ID(entity)) === entity ||
			(this.world.exists(entity) && !this.world.contains(entity));
		return didEnd ? "ended" : "unknown";
	}

	/**
	 * Returns the info that {@link FluxJecs.getContextInfo} gives while the
	 * context is not active.
	 *
	 * @param context - The context name to query.
	 * @returns Context info record whose `active` is false.
	 * @see FluxCore.getInertContextInfo
	 */
	public getInertContextInfo(context: keyof C & string): ContextInfo<T> {
		return this.core.getInertContextInfo(context);
	}

	/**
	 * Returns the action state of an entity that has no input.
	 *
	 * @returns A new state, in which each read is inert.
	 * @see FluxCore.getInertState
	 */
	public getInertState(): ActionState<T> {
		return this.core.getInertState();
	}

	/**
	 * Returns the value an inert read of the action reports.
	 *
	 * @template A - The action name, narrowing the returned value type.
	 * @param action - The action to resolve.
	 * @returns The action type's neutral value.
	 * @see FluxCore.getNeutralValue
	 */
	public getNeutralValue<A extends AllActions<T>>(action: A): ActionValue<T, A> {
		return this.core.getNeutralValue(action);
	}

	/**
	 * Returns the action state of the given entity. It is the same object as
	 * the {@link FluxJecs.ActionState} component of the entity.
	 *
	 * @param entity - The entity to query.
	 * @returns The typed action state for querying input.
	 * @throws If the entity is not registered.
	 */
	public getState(entity: Entity): ActionState<T> {
		return this.core.getState(toHandle(entity));
	}

	/**
	 * Checks whether a context is active for the given entity.
	 *
	 * @param entity - The entity to check.
	 * @param context - The context name to check.
	 * @returns True if the context is active.
	 */
	public hasContext(entity: Entity, context: keyof C & string): boolean {
		return this.core.hasContext(toHandle(entity), context);
	}

	/**
	 * Loads binding overrides that {@link FluxJecs.serializeBindings} gave. The
	 * new state replaces every override of the entity.
	 *
	 * @param entity - The entity to load bindings into.
	 * @param data - The binding state to load.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.loadBindings
	 */
	public loadBindings(entity: Entity, data: BindingState<T>): void {
		this.core.loadBindings(toHandle(entity), data);
	}

	/**
	 * Replaces the bindings of an action on every platform.
	 *
	 * @template A - The action name.
	 * @param options - The entity, the action to rebind, and its new bindings.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.rebind
	 */
	public rebind<A extends AllActions<T>>(options: RebindOptions<T, A, Entity>): void {
		this.core.rebind(toCoreOptions(options));
	}

	/**
	 * Replaces every binding override of the entity, as
	 * {@link FluxJecs.loadBindings} does.
	 *
	 * @param entity - The entity to rebind.
	 * @param bindings - The complete binding state to apply.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.rebindAll
	 */
	public rebindAll(entity: Entity, bindings: BindingState<T>): void {
		this.core.rebindAll(toHandle(entity), bindings);
	}

	/**
	 * Replaces the bindings of an action on one platform. The other platforms
	 * do not change.
	 *
	 * @template A - The action name.
	 * @param options - The entity, the action to rebind, the platform, and its new
	 *   bindings.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.rebindForPlatform
	 */
	public rebindForPlatform<A extends AllActions<T>>(
		options: RebindPlatformOptions<T, A, Entity>,
	): void {
		this.core.rebindForPlatform(toCoreOptions(options));
	}

	/**
	 * Registers an entity as an input consumer, and makes its input instances
	 * below the parent.
	 *
	 * The entity gets the {@link FluxJecs.ActionState} component and the tag of
	 * each context. When you delete the entity or remove that component, flux
	 * unregisters the entity and destroys the instances.
	 *
	 * @param options - The entity as the handle, the contexts to activate, and the
	 *   parent of the instances.
	 * @throws If the world does not contain the entity, such as after a delete.
	 * @throws If the entity is already registered.
	 */
	public register(options: RegisterAsOptions<keyof C & string, Entity>): void {
		const entity = options.handle;
		this.prepare(entity);
		this.core.registerAs(toCoreOptions(options));
		this.addInput(entity);
	}

	/**
	 * Deactivates a context for the given entity and removes its tag.
	 *
	 * @param entity - The entity to remove the context from.
	 * @param context - The context name to deactivate.
	 * @throws If the context is not active for this entity.
	 */
	public removeContext(entity: Entity, context: keyof C & string): void {
		this.core.removeContext(toHandle(entity), context);
		this.world.remove(entity, this.contexts[context]);
	}

	/**
	 * Removes every binding override of the entity.
	 *
	 * @param entity - The entity to reset.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.resetAllBindings
	 */
	public resetAllBindings(entity: Entity): void {
		this.core.resetAllBindings(toHandle(entity));
	}

	/**
	 * Removes the binding overrides of every action on one platform.
	 *
	 * @param entity - The entity to reset.
	 * @param platform - The platform to reset.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.resetAllBindingsForPlatform
	 */
	public resetAllBindingsForPlatform(entity: Entity, platform: RebindPlatform): void {
		this.core.resetAllBindingsForPlatform(toHandle(entity), platform);
	}

	/**
	 * Removes the binding overrides of one action.
	 *
	 * @param entity - The entity to reset.
	 * @param action - The action to reset.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.resetBindings
	 */
	public resetBindings(entity: Entity, action: AllActions<T>): void {
		this.core.resetBindings(toHandle(entity), action);
	}

	/**
	 * Removes the binding override of one action on one platform.
	 *
	 * @param options - The entity, the action and the platform to reset.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.resetBindingsForPlatform
	 */
	public resetBindingsForPlatform(options: ResetPlatformOptions<T, Entity>): void {
		this.core.resetBindingsForPlatform(toCoreOptions(options));
	}

	/**
	 * Returns the binding overrides of the entity, to save them.
	 *
	 * @param entity - The entity to serialize.
	 * @returns The overrides by action name and platform.
	 * @throws If the entity is subscribed.
	 * @see FluxCore.serializeBindings
	 */
	public serializeBindings(entity: Entity): BindingState<T> {
		return this.core.serializeBindings(toHandle(entity));
	}

	/**
	 * Injects a synthetic action value for testing or replay.
	 *
	 * @template A - The action name.
	 * @param options - The entity, the action to simulate, and the value to inject.
	 */
	public simulateAction<A extends AllActions<T>>(
		options: SimulateActionOptions<T, A, Entity>,
	): void {
		this.core.simulateAction(toCoreOptions(options));
	}

	/**
	 * Registers an entity that reads the input instances that the server made
	 * below the parent.
	 *
	 * The entity gets the {@link FluxJecs.ActionState} component and the tag of
	 * each context. When you delete the entity or remove that component, flux
	 * unregisters the entity, and another one can subscribe to the parent.
	 *
	 * @param options - The entity as the handle, the contexts to subscribe to, and
	 *   the parent of the instances that the server created.
	 * @returns A cancel function that stops the search for contexts and actions
	 * that arrive later.
	 * @throws If the world does not contain the entity, such as after a delete.
	 * @throws If the entity is already registered.
	 * @throws If another entity subscribes to the same parent. Read the input of
	 *   that entity, or give each entity of the server its own Folder.
	 */
	public subscribe(options: RegisterAsOptions<keyof C & string, Entity>): () => void {
		const entity = options.handle;
		this.prepare(entity);
		const cancel = this.core.subscribeAs(toCoreOptions(options));
		this.addInput(entity);
		return cancel;
	}

	/**
	 * Unregisters an entity that stays in the world, and removes its action
	 * state and context tags. A delete of the entity does this too.
	 *
	 * @param entity - The entity to unregister.
	 * @throws If the entity is not registered. A deleted entity is not.
	 */
	public unregister(entity: Entity): void {
		this.core.unregister(toHandle(entity));
		this.entities.delete(entity);
		this.removeInput(entity);
	}

	/**
	 * Advances the input of every registered entity by one frame.
	 *
	 * It then removes the context tags of each entity that lost its
	 * {@link FluxJecs.ActionState} component after the last update.
	 *
	 * @param deltaTime - Time elapsed since last frame in seconds.
	 */
	public update(deltaTime: number): void {
		this.core.update(deltaTime);
		this.removeStaleTags();
	}

	private addInput(entity: Entity): void {
		this.entities.add(entity);
		this.lastRegistered.set(ECS_ID(entity), entity);
		const contexts = this.getContexts(entity);
		this.world.set(entity, this.ActionState, this.getState(entity));
		for (const context of contexts) {
			if (!this.entities.has(entity)) {
				return;
			}

			this.world.add(entity, this.contexts[context]);
		}
	}

	private dropStaleTags(entity: Entity): void {
		if (this.staleTagged.delete(entity) && this.world.contains(entity)) {
			this.removeTags(entity);
		}
	}

	private prepare(entity: Entity): void {
		this.dropStaleTags(entity);
		if (!this.world.contains(entity)) {
			error(`entity is not in the world: ${entity}`);
		}
	}

	private releaseRemoved(entity: Entity): void {
		if (!this.entities.delete(entity)) {
			return;
		}

		this.core.unregister(toHandle(entity));
		this.staleTagged.add(entity);
	}

	private removeInput(entity: Entity): void {
		if (!this.world.contains(entity)) {
			return;
		}

		this.world.remove(entity, this.ActionState);
		this.removeTags(entity);
	}

	private removeStaleTags(): void {
		if (this.staleTagged.isEmpty()) {
			return;
		}

		for (const entity of [...this.staleTagged]) {
			this.dropStaleTags(entity);
		}
	}

	private removeTags(entity: Entity): void {
		for (const [, tag] of pairs<Record<string, Tag>>(this.contexts)) {
			this.world.remove(entity, tag);
		}
	}
}

function createContextTags<Name extends string>(
	world: World,
	contexts: Record<Name, ContextConfig>,
): Readonly<Record<Name, Tag>> {
	const configs: Record<string, ContextConfig> = contexts;
	const tags: Record<string, Tag> = {};
	for (const [name] of pairs(configs)) {
		tags[name] = world.entity();
	}

	return table.freeze(tags);
}

function toHandle(entity: Entity): InputHandle {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- An entity and a handle are two brands of the same number.
	return entity as unknown as InputHandle;
}

function toCoreOptions<Options extends { readonly handle: Entity }>(
	options: Options,
): Omit<Options, "handle"> & { readonly handle: InputHandle } {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- An entity and a handle are two brands of the same number.
	return options as unknown as Omit<Options, "handle"> & { readonly handle: InputHandle };
}
