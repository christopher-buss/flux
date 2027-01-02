import type { ActionConfig, ActionMap } from "../../actions/action-types";
import type { BindingLike } from "../../bindings/binding-types";
import { getContextConfig, getContextPriority } from "../../contexts/context-config";
import type { ContextConfig } from "../../contexts/define";
import { setInputBindings } from "./input-binding";

export const INPUT_FOLDER_NAME = "input";

export type InstanceSearch = Array<RBXScriptConnection>;

export interface InputInstanceData {
	readonly actionsByContext: Map<string, Map<string, InputAction>>;
	readonly enabledByContext: Map<string, boolean>;
	readonly inputContexts: Map<string, InputContext>;
	readonly instances: Array<Instance>;
	readonly made: Set<Instance>;
	readonly owned: boolean;
	readonly parent: Instance;
	readonly searches: Set<InstanceSearch>;
}

type InstanceDataOptions = Pick<InputInstanceData, "made" | "owned" | "parent">;

interface CreateInstancesOptions {
	readonly actions: ActionMap;
	readonly contextNames: ReadonlyArray<string>;
	readonly contexts: Record<string, ContextConfig>;
	readonly made: Set<Instance>;
	readonly parent: Instance;
}

interface ContextOptions {
	readonly actions: ActionMap;
	readonly config: ContextConfig;
	readonly contextName: string;
}

interface LateActionOptions {
	readonly onLateAction?: (actionName: string) => void;
	readonly search: InstanceSearch;
}

interface AddContextOptions extends ContextOptions, LateActionOptions {}

interface CreateActionOptions {
	readonly name: string;
	readonly bindings: ReadonlyArray<BindingLike>;
	readonly config: ActionConfig;
}

interface MissingActionsOptions {
	readonly actions: ActionMap;
	readonly config: ContextConfig;
	readonly inputContext: InputContext;
}

interface StoreContextOptions {
	readonly actions: ActionMap;
	readonly contextName: string;
	readonly inputContext: InputContext;
}

interface AdoptContextOptions extends LateActionOptions, StoreContextOptions {}

interface ContextSwitch {
	readonly contextName: string;
	readonly isEnabled: boolean;
}

export function createInstanceData({
	made,
	owned,
	parent,
}: InstanceDataOptions): InputInstanceData {
	return {
		actionsByContext: new Map<string, Map<string, InputAction>>(),
		enabledByContext: new Map<string, boolean>(),
		inputContexts: new Map<string, InputContext>(),
		instances: [],
		made,
		owned,
		parent,
		searches: new Set<InstanceSearch>(),
	};
}

export function adoptInputContext(data: InputInstanceData, options: AdoptContextOptions): void {
	const { actions, contextName, inputContext, onLateAction, search } = options;
	const previous = data.inputContexts.get(contextName);
	const known = previous === inputContext ? data.actionsByContext.get(contextName) : undefined;
	const inputActions = known ?? storeInputContext(data, options);

	function adoptAction(child: Instance): void {
		if (
			!isKnownInputAction(actions, child) ||
			child.Parent !== inputContext ||
			data.made.has(child)
		) {
			return;
		}

		destroyCreated(data, inputActions.get(child.Name));
		inputActions.set(child.Name, child);
		onLateAction?.(child.Name);
	}

	if (known !== undefined) {
		for (const child of inputContext.GetChildren()) {
			adoptAction(child);
		}
	}

	search.push(inputContext.ChildAdded.Connect(adoptAction));
}

export function createInputInstances({
	actions,
	contextNames,
	contexts,
	made,
	parent,
}: CreateInstancesOptions): InputInstanceData {
	const data = createInstanceData({ made, owned: true, parent });
	for (const contextName of contextNames) {
		if (data.inputContexts.has(contextName)) {
			continue;
		}

		const config = getContextConfig(contexts, contextName);
		createInputContext(data, { actions, config, contextName });
	}

	const folder = getOrCreateInputFolder(parent);
	for (const inputContext of data.instances) {
		inputContext.Parent = folder;
	}

	return data;
}

export function addInputContext(data: InputInstanceData, options: AddContextOptions): void {
	const { actions, config, contextName } = options;
	const inputContext = findInputContext(data, contextName);
	if (inputContext === undefined) {
		createInputContext(data, options).Parent = getOrCreateInputFolder(data.parent);
		return;
	}

	const inputActions = createMissingActions(data, { actions, config, inputContext });
	for (const inputAction of inputActions) {
		data.instances.push(inputAction);
		data.made.add(inputAction);
	}

	adoptInputContext(data, { ...options, inputContext });
}

export function openSearch({ searches }: InputInstanceData): InstanceSearch {
	const search: InstanceSearch = [];
	searches.add(search);
	return search;
}

export function stopSearch({ searches }: InputInstanceData, search: InstanceSearch): void {
	searches.delete(search);
	for (const connection of search) {
		connection.Disconnect();
	}
}

export function destroyInputInstances(data: InputInstanceData): void {
	for (const search of data.searches) {
		stopSearch(data, search);
	}

	for (const instance of data.instances) {
		data.made.delete(instance);
		instance.Destroy();
	}
}

export function setContextEnabled(
	{ enabledByContext, inputContexts }: InputInstanceData,
	{ contextName, isEnabled }: ContextSwitch,
): void {
	enabledByContext.set(contextName, isEnabled);
	const inputContext = inputContexts.get(contextName);
	if (inputContext !== undefined) {
		inputContext.Enabled = isEnabled;
	}
}

function destroyCreated(
	{ instances, made }: InputInstanceData,
	instance: Instance | undefined,
): void {
	if (instance === undefined || !instances.includes(instance)) {
		return;
	}

	made.delete(instance);
	instance.Destroy();
}

function isKnownInputAction(actions: ActionMap, child: Instance): child is InputAction {
	return classIs(child, "InputAction") && actions[child.Name] !== undefined;
}

function indexInputActions(
	{ instances, made }: InputInstanceData,
	{ actions, inputContext }: Pick<StoreContextOptions, "actions" | "inputContext">,
): Map<string, InputAction> {
	const inputActions = new Map<string, InputAction>();
	for (const child of inputContext.GetChildren()) {
		const isOfOtherHandle = made.has(child) && !instances.includes(child);
		if (!isOfOtherHandle && isKnownInputAction(actions, child)) {
			inputActions.set(child.Name, child);
		}
	}

	return inputActions;
}

function storeInputContext(
	data: InputInstanceData,
	{ actions, contextName, inputContext }: StoreContextOptions,
): Map<string, InputAction> {
	const { actionsByContext, enabledByContext, inputContexts } = data;
	destroyCreated(data, inputContexts.get(contextName));
	const isEnabled = enabledByContext.get(contextName);
	if (isEnabled !== undefined) {
		inputContext.Enabled = isEnabled;
	}

	const inputActions = indexInputActions(data, { actions, inputContext });
	actionsByContext.set(contextName, inputActions);
	inputContexts.set(contextName, inputContext);
	return inputActions;
}

function createInputAction({ name, bindings, config }: CreateActionOptions): InputAction {
	const inputAction = new Instance("InputAction");
	inputAction.Name = name;
	inputAction.Type = Enum.InputActionType[config.type];
	setInputBindings(inputAction, bindings);
	return inputAction;
}

function createMissingActions(
	data: InputInstanceData,
	{ actions, config, inputContext }: MissingActionsOptions,
): ReadonlyArray<InputAction> {
	const present = indexInputActions(data, { actions, inputContext });
	const created = new Array<InputAction>();
	for (const [name, actionConfig] of pairs(actions)) {
		const bindings = config.bindings[name];
		if (bindings !== undefined && !present.has(name)) {
			created.push(createInputAction({ name, bindings, config: actionConfig }));
		}
	}

	for (const inputAction of created) {
		inputAction.Parent = inputContext;
	}

	return created;
}

function createInputContext(
	data: InputInstanceData,
	{ actions, config, contextName }: ContextOptions,
): InputContext {
	const inputContext = new Instance("InputContext");
	inputContext.Name = contextName;
	inputContext.Priority = getContextPriority(config);
	inputContext.Sink = config.sink === true;
	createMissingActions(data, { actions, config, inputContext });
	storeInputContext(data, { actions, contextName, inputContext });
	data.instances.push(inputContext);
	data.made.add(inputContext);
	return inputContext;
}

function findInputFolder(parent: Instance): Folder | undefined {
	const existing = parent.FindFirstChild(INPUT_FOLDER_NAME);
	return existing !== undefined && classIs(existing, "Folder") ? existing : undefined;
}

function getOrCreateInputFolder(parent: Instance): Folder {
	const existing = findInputFolder(parent);
	if (existing !== undefined) {
		return existing;
	}

	const folder = new Instance("Folder");
	folder.Name = INPUT_FOLDER_NAME;
	folder.Parent = parent;
	return folder;
}

function findInputContext(
	{ made, parent }: InputInstanceData,
	contextName: string,
): InputContext | undefined {
	const children = findInputFolder(parent)?.GetChildren() ?? [];
	for (const child of children) {
		if (child.Name === contextName && classIs(child, "InputContext") && !made.has(child)) {
			return child;
		}
	}

	return undefined;
}
