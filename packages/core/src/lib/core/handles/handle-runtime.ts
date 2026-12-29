import type { ActionConfig, ActionMap, ActionType, AllActions } from "../../actions/action-types";
import { ActiveContexts } from "../../contexts/active-contexts";
import { getContextConfig } from "../../contexts/context-config";
import type { ContextConfig } from "../../contexts/define";
import type { InputHandle } from "../core-types";
import { searchInputContexts } from "../instances/find-instances";
import type { InputInstanceData, InstanceSearch } from "../instances/input-instances";
import {
	addInputContext,
	adoptInputContext,
	destroyInputInstances,
	openSearch,
	setContextEnabled,
	stopSearch,
} from "../instances/input-instances";
import { resolveActionInstance } from "../instances/resolve-action";
import type { InternalActionState } from "../state/action-state";
import { createActionState } from "../state/action-state";
import type { ActionState } from "../state/action-state-types";
import type { ActionValue, ActionValueType } from "../state/value";
import { isValueOfKind } from "../state/value";
import { ActionRunner } from "./action-runner";
import { HandleBindings } from "./handle-bindings";
import { ReplicationWatch } from "./replication-watch";

export interface HandleSettings<T extends ActionMap> {
	readonly actions: T;
	readonly contexts: Record<string, ContextConfig>;
	readonly isDebug: boolean;
	readonly isNativeReplication: boolean;
	readonly onReplicationTimeout: (message: string) => void;
}

export interface HandleRuntimeOptions<T extends ActionMap, Name extends string> {
	readonly contextNames: ReadonlyArray<Name>;
	readonly handle: InputHandle;
	readonly instances: InputInstanceData;
	readonly settings: HandleSettings<T>;
}

interface AddedSearch {
	readonly search: InstanceSearch;
}

interface ActionSlot {
	readonly name: string;
	readonly kind: ActionType;
	readonly replicationWatch: ReplicationWatch | undefined;
	readonly runner: ActionRunner;
}

interface Frame<Name extends string> {
	readonly deltaTime: number;
	readonly order: ReadonlyArray<Name>;
}

export class HandleRuntime<T extends ActionMap, Name extends string> {
	private readonly actions: T;
	private readonly addedSearches = new Map<Name, AddedSearch>();
	private readonly contexts: Record<string, ContextConfig>;
	private readonly handle: InputHandle;
	private readonly instances: InputInstanceData;
	private readonly internalState: InternalActionState;
	private readonly isNativeReplication: boolean;
	private readonly simulatedValues = new Map<string, ActionValueType>();
	private readonly slots: ReadonlyArray<ActionSlot>;

	public readonly activeContexts: ActiveContexts<Name>;
	public readonly bindings: HandleBindings<T>;
	public readonly state: ActionState<T>;

	constructor({ contextNames, handle, instances, settings }: HandleRuntimeOptions<T, Name>) {
		const { actions, contexts, isDebug, isNativeReplication } = settings;
		this.actions = actions;
		this.activeContexts = new ActiveContexts(contexts, contextNames);
		this.contexts = contexts;
		this.handle = handle;
		this.instances = instances;
		this.isNativeReplication = isNativeReplication;
		const [state, internalState] = createActionState(actions, { debug: isDebug });
		this.state = state;
		this.internalState = internalState;
		this.slots = createSlots(settings);
		this.bindings = new HandleBindings({
			actions,
			activeContexts: this.activeContexts,
			contexts,
			instances,
		});
	}

	public addContext(name: Name): () => void {
		const config = getContextConfig(this.contexts, name);
		if (this.activeContexts.has(name)) {
			error(`context already active: ${name}`);
		}

		assert(
			this.instances.owned || !this.isNativeReplication,
			"cannot call addContext on a subscribed handle with native replication",
		);

		const search = this.addedSearches.get(name)?.search ?? this.startSearch(name, config);
		const added = { search } satisfies AddedSearch;
		this.addedSearches.set(name, added);
		setContextEnabled(this.instances, { contextName: name, isEnabled: true });
		this.activeContexts.add(name);
		return () => {
			if (this.addedSearches.get(name) !== added) {
				return;
			}

			this.addedSearches.delete(name);
			stopSearch(this.instances, search);
		};
	}

	public destroy(): void {
		destroyInputInstances(this.instances);
	}

	public getOwnedBindings(): HandleBindings<T> {
		assert(this.instances.owned, "cannot rebind a subscribed handle");
		return this.bindings;
	}

	public isSubscribedTo(parent: Instance): boolean {
		return !this.instances.owned && this.instances.parent === parent;
	}

	public removeContext(name: Name): void {
		this.activeContexts.remove(name);
		setContextEnabled(this.instances, { contextName: name, isEnabled: false });
	}

	public simulateAction<A extends AllActions<T>>(action: A, value: ActionValue<T, A>): void {
		this.simulatedValues.set(action, value);
	}

	public update(deltaTime: number): void {
		this.internalState.endFrame();
		const modifierContext = { deltaTime, handle: this.handle };
		const frame = { deltaTime, order: this.activeContexts.getResolutionOrder() };
		for (const slot of this.slots) {
			const rawValue = this.isDeclared(slot, frame)
				? this.readRawValue(slot, frame)
				: undefined;
			const result =
				rawValue === undefined
					? slot.runner.reset()
					: slot.runner.process(rawValue, modifierContext);
			this.internalState.updateAction({
				action: slot.name,
				deltaTime,
				triggerState: result.triggerState,
				value: result.value,
			});
		}

		this.simulatedValues.clear();
	}

	private isDeclared({ name }: ActionSlot, { order }: Frame<Name>): boolean {
		for (const contextName of order) {
			if (getContextConfig(this.contexts, contextName).bindings[name] !== undefined) {
				return true;
			}
		}

		return false;
	}

	private readRawValue(
		{ name, kind, replicationWatch }: ActionSlot,
		{ deltaTime, order }: Frame<Name>,
	): ActionValueType | undefined {
		const simulated = this.simulatedValues.get(name);
		if (simulated !== undefined) {
			if (!isValueOfKind(kind, simulated)) {
				error(`simulated value for "${name}" does not match its action type "${kind}"`);
			}

			replicationWatch?.clear();
			return simulated;
		}

		const inputAction = resolveActionInstance(this.instances.actionsByContext, order, name);
		if (inputAction === undefined) {
			assert(!this.instances.owned, `missing InputAction instance for: ${name}`);
			replicationWatch?.wait(deltaTime);
			return undefined;
		}

		replicationWatch?.clear();
		return readInputAction(inputAction, kind);
	}

	private startSearch(name: Name, config: ContextConfig): InstanceSearch {
		const { actions, bindings, instances } = this;
		const search = openSearch(instances);
		const options = {
			actions,
			contextName: name,
			onLateAction: (actionName: string) => {
				bindings.applyToAction(name, actionName);
			},
			search,
		};
		const inputContext = instances.inputContexts.get(name);
		if (inputContext !== undefined && !instances.instances.includes(inputContext)) {
			adoptInputContext(instances, { ...options, inputContext });
			return search;
		}

		if (!instances.owned) {
			searchInputContexts(instances, { actions, contextNames: [name], search });
		}

		if (!instances.inputContexts.has(name)) {
			addInputContext(instances, { ...options, config });
			bindings.applyToContext(name);
		}

		return search;
	}
}

function createSlots({
	actions,
	isDebug,
	onReplicationTimeout,
}: HandleSettings<ActionMap>): ReadonlyArray<ActionSlot> {
	const slots = new Array<ActionSlot>();
	for (const [name, config] of pairs(actions as Record<string, ActionConfig>)) {
		slots.push({
			name,
			kind: config.type,
			replicationWatch: isDebug
				? new ReplicationWatch(name, onReplicationTimeout)
				: undefined,
			runner: new ActionRunner(config),
		});
	}

	return slots;
}

function readInputAction(inputAction: InputAction, kind: ActionType): ActionValueType {
	const rawValue = inputAction.GetState();
	if (!isValueOfKind(kind, rawValue)) {
		error(
			`InputAction "${inputAction.Name}" returned an unexpected value type: ` +
				`${typeOf(rawValue)} (expected ${kind})`,
		);
	}

	return rawValue;
}
