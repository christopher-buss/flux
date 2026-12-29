import type { ActionMap, AllActions } from "../actions/action-types";
import type { ContextConfig } from "./define";

const DEFAULT_CONTEXT_PRIORITY = 1000;

export function getContextConfig(
	contexts: Record<string, ContextConfig>,
	name: string,
): ContextConfig {
	const config = contexts[name];
	if (config === undefined) {
		error(`unknown context: ${name}`);
	}

	return config;
}

export function freezeContextBindings(contexts: Record<string, ContextConfig>): void {
	for (const [, { bindings }] of pairs(contexts)) {
		for (const [, actionBindings] of pairs(bindings)) {
			if (!table.isfrozen(actionBindings)) {
				table.freeze(actionBindings);
			}
		}
	}
}

export function getContextPriority({ priority = DEFAULT_CONTEXT_PRIORITY }: ContextConfig): number {
	return priority;
}

export function listContextActions<T extends ActionMap>(
	actions: T,
	{ bindings }: ContextConfig,
): Array<AllActions<T>> {
	const result = new Array<AllActions<T>>();
	for (const [name] of pairs(actions as ActionMap)) {
		if (bindings[name] !== undefined) {
			result.push(name);
		}
	}

	return result;
}
