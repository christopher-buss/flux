import type { ActionMap, AllActions } from "../../actions/action-types";
import type {
	BindingOrigin,
	BindingState,
	OverrideTarget,
	PlatformBindings,
	RebindPlatform,
} from "../../bindings/binding-overrides";
import { BindingOverrides } from "../../bindings/binding-overrides";
import type { BindingLike } from "../../bindings/binding-types";
import { filterBindingsByPlatform, INPUT_PLATFORMS } from "../../bindings/classify";
import type { ActiveContexts } from "../../contexts/active-contexts";
import { getContextConfig } from "../../contexts/context-config";
import type { ContextConfig } from "../../contexts/define";
import { assertValidBindings, setInputBindings } from "../instances/input-binding";
import type { InputInstanceData } from "../instances/input-instances";
import { resolveActionInstance } from "../instances/resolve-action";

type LoadedBindings = Readonly<Record<string, PlatformBindings | undefined>>;

interface HandleBindingsOptions<T extends ActionMap> {
	readonly actions: T;
	readonly activeContexts: Pick<ActiveContexts<string>, "list">;
	readonly contexts: Record<string, ContextConfig>;
	readonly instances: InputInstanceData;
}

export class HandleBindings<T extends ActionMap> {
	private readonly actions: T;
	private readonly activeContexts: Pick<ActiveContexts<string>, "list">;
	private readonly contexts: Record<string, ContextConfig>;
	private readonly instances: InputInstanceData;
	private readonly overrides = new BindingOverrides<T>();

	constructor({ actions, activeContexts, contexts, instances }: HandleBindingsOptions<T>) {
		this.actions = actions;
		this.activeContexts = activeContexts;
		this.contexts = contexts;
		this.instances = instances;
	}

	public applyToAction(contextName: string, action: string): void {
		if (isKnownAction(this.actions, action) && this.overrides.has(action)) {
			this.rebuildInContext(contextName, action);
		}
	}

	public applyToContext(contextName: string): void {
		for (const [action] of pairs(this.actions as ActionMap)) {
			this.applyToAction(contextName, action);
		}
	}

	public get(action: AllActions<T>, context: string | undefined): ReadonlyArray<BindingLike> {
		return this.overrides.compose(action, this.listDeclared(action, context));
	}

	public getAll(context: string | undefined): Record<AllActions<T>, ReadonlyArray<BindingLike>> {
		const result: Record<string, ReadonlyArray<BindingLike>> = {};
		for (const [action] of pairs(this.actions as ActionMap)) {
			result[action] = this.get(action, context);
		}

		return result;
	}

	public getForPlatform(
		target: OverrideTarget<T>,
		context: string | undefined,
	): ReadonlyArray<BindingLike> {
		return this.overrides.composePlatform(target, this.listDeclared(target.action, context));
	}

	public getOrigin(target: OverrideTarget<T>, context: string | undefined): BindingOrigin {
		const hasOverride = this.overrides.get(target) !== undefined;
		if (hasOverride && context === undefined) {
			return "override";
		}

		const contextNames = context !== undefined ? [context] : this.activeContexts.list();
		const isDeclared = contextNames.some((name) => {
			return getContextConfig(this.contexts, name).bindings[target.action] !== undefined;
		});
		if (!isDeclared) {
			return "undeclared";
		}

		return hasOverride ? "override" : "default";
	}

	public load(state: BindingState<T>): void {
		const known = this.pickKnownActions(state);
		this.overrides.clear();
		for (const [action, bindings] of known) {
			this.overrides.set(action, bindings);
		}

		this.rebuildAll();
	}

	public rebind(action: AllActions<T>, bindings: ReadonlyArray<BindingLike>): void {
		assert(isKnownAction(this.actions, action), `unknown action: ${action}`);
		assertValidBindings(bindings, action);
		this.overrides.set(action, {
			gamepad: filterBindingsByPlatform(bindings, "gamepad"),
			keyboard: filterBindingsByPlatform(bindings, "keyboard"),
			touch: filterBindingsByPlatform(bindings, "touch"),
		});
		this.rebuild(action);
	}

	public rebindForPlatform(
		target: OverrideTarget<T>,
		bindings: ReadonlyArray<BindingLike>,
	): void {
		assert(isKnownAction(this.actions, target.action), `unknown action: ${target.action}`);
		assertValidBindings(bindings, target.action);
		this.overrides.setPlatform(target, bindings);
		this.rebuild(target.action);
	}

	public reset(action: AllActions<T>): void {
		this.overrides.delete(action);
		this.rebuild(action);
	}

	public resetAll(): void {
		this.overrides.clear();
		this.rebuildAll();
	}

	public resetAllForPlatform(platform: RebindPlatform): void {
		for (const [action] of pairs(this.actions as ActionMap)) {
			this.resetForPlatform({ action, platform });
		}
	}

	public resetForPlatform(target: OverrideTarget<T>): void {
		if (this.overrides.deletePlatform(target)) {
			this.rebuild(target.action);
		}
	}

	public serialize(): BindingState<T> {
		return this.overrides.serialize();
	}

	private getDeclared(contextName: string, action: AllActions<T>): ReadonlyArray<BindingLike> {
		return getContextConfig(this.contexts, contextName).bindings[action] ?? [];
	}

	private listDeclared(
		action: AllActions<T>,
		context: string | undefined,
	): ReadonlyArray<BindingLike> {
		if (context !== undefined) {
			return this.getDeclared(context, action);
		}

		const merged = new Array<BindingLike>();
		for (const contextName of this.activeContexts.list()) {
			for (const binding of this.getDeclared(contextName, action)) {
				if (!merged.includes(binding)) {
					merged.push(binding);
				}
			}
		}

		return merged;
	}

	private pickKnownActions(
		state: LoadedBindings,
	): ReadonlyArray<[AllActions<T>, PlatformBindings]> {
		const known = new Array<[AllActions<T>, PlatformBindings]>();
		for (const [action, platformBindings] of pairs(state)) {
			if (!isKnownAction(this.actions, action)) {
				if (_G.__DEV__) {
					warn(
						`[flux] dropping unknown action from loaded bindings: ${tostring(action)}`,
					);
				}

				continue;
			}

			for (const platform of INPUT_PLATFORMS) {
				assertValidBindings(platformBindings[platform] ?? [], action);
			}

			known.push([action, platformBindings]);
		}

		return known;
	}

	private rebuild(action: AllActions<T>): void {
		for (const [contextName] of this.instances.actionsByContext) {
			this.rebuildInContext(contextName, action);
		}
	}

	private rebuildAll(): void {
		for (const [action] of pairs(this.actions as ActionMap)) {
			this.rebuild(action);
		}
	}

	private rebuildInContext(contextName: string, action: AllActions<T>): void {
		const inputAction = resolveActionInstance(
			this.instances.actionsByContext,
			[contextName],
			action,
		);
		if (inputAction !== undefined) {
			const declared = this.getDeclared(contextName, action);
			setInputBindings(inputAction, this.overrides.compose(action, declared));
		}
	}
}

function isKnownAction<T extends ActionMap>(actions: T, action: string): action is AllActions<T> {
	return actions[action] !== undefined;
}
