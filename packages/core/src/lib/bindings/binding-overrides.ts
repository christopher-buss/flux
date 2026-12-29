import type { ActionMap, AllActions } from "../actions/action-types";
import type { BindingLike } from "./binding-types";
import type { InputPlatform } from "./classify";
import { filterBindingsByPlatform, INPUT_PLATFORMS } from "./classify";

/**
 * Where the bindings of an action on one platform come from.
 *
 * - `"default"`: the bindings that the code declares.
 * - `"override"`: bindings that the player chose, or removed.
 * - `"undeclared"`: no bindings, because the context does not declare the
 *   action.
 */
export type BindingOrigin = "default" | "override" | "undeclared";

/**
 * The platforms whose bindings can change on their own.
 *
 * Touch is not one of them: a touch binding can hold a `GuiButton`, which
 * cannot go in a save. An operation on a whole action does change touch.
 */
export type RebindPlatform = Exclude<InputPlatform, "touch">;

/**
 * The binding overrides of one action, by platform.
 *
 * An empty array means that the player removed the bindings of the platform. A
 * platform that is absent uses the bindings that the code declares.
 */
export type PlatformBindings = Readonly<Partial<Record<InputPlatform, ReadonlyArray<BindingLike>>>>;

/**
 * Maps action names to their binding overrides. This is the form to save.
 * @template Actions - The action map defining available action names.
 */
export type BindingState<Actions extends ActionMap = ActionMap> = Partial<
	Record<AllActions<Actions>, PlatformBindings>
>;

export interface OverrideTarget<Actions extends ActionMap> {
	readonly action: AllActions<Actions>;
	readonly platform: InputPlatform;
}

export class BindingOverrides<T extends ActionMap> {
	private readonly byAction = new Map<
		AllActions<T>,
		Map<InputPlatform, ReadonlyArray<BindingLike>>
	>();

	public clear(): void {
		this.byAction.clear();
	}

	public compose(
		action: AllActions<T>,
		declared: ReadonlyArray<BindingLike>,
	): ReadonlyArray<BindingLike> {
		if (!this.has(action)) {
			return declared;
		}

		const result = new Array<BindingLike>();
		for (const platform of INPUT_PLATFORMS) {
			const bindings = this.composePlatform({ action, platform }, declared);
			for (const binding of bindings) {
				result.push(binding);
			}
		}

		return result;
	}

	public composePlatform(
		target: OverrideTarget<T>,
		declared: ReadonlyArray<BindingLike>,
	): ReadonlyArray<BindingLike> {
		return this.get(target) ?? filterBindingsByPlatform(declared, target.platform);
	}

	public delete(action: AllActions<T>): void {
		this.byAction.delete(action);
	}

	public deletePlatform({ action, platform }: OverrideTarget<T>): boolean {
		const platforms = this.byAction.get(action);
		if (platforms?.delete(platform) !== true) {
			return false;
		}

		if (platforms.isEmpty()) {
			this.delete(action);
		}

		return true;
	}

	public get({ action, platform }: OverrideTarget<T>): ReadonlyArray<BindingLike> | undefined {
		return this.byAction.get(action)?.get(platform);
	}

	public has(action: AllActions<T>): boolean {
		return this.byAction.has(action);
	}

	public serialize(): BindingState<T> {
		const state: BindingState<T> = {};
		for (const [action, platforms] of this.byAction) {
			const bindings: Partial<Record<InputPlatform, ReadonlyArray<BindingLike>>> = {};
			for (const [platform, bucket] of platforms) {
				bindings[platform] = [...bucket];
			}

			state[action] = bindings;
		}

		return state;
	}

	public set(action: AllActions<T>, bindings: PlatformBindings): void {
		this.delete(action);
		for (const platform of INPUT_PLATFORMS) {
			const bucket = bindings[platform];
			if (bucket !== undefined) {
				this.setPlatform({ action, platform }, bucket);
			}
		}
	}

	public setPlatform(
		{ action, platform }: OverrideTarget<T>,
		bindings: ReadonlyArray<BindingLike>,
	): void {
		let platforms = this.byAction.get(action);
		if (platforms === undefined) {
			platforms = new Map<InputPlatform, ReadonlyArray<BindingLike>>();
			this.byAction.set(action, platforms);
		}

		platforms.set(platform, table.freeze([...bindings]));
	}
}
