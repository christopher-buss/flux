import type { ActionMap } from "../actions/action-types";
import type { ContextConfig } from "../contexts/define";
import { assertValidBindings } from "./instances/input-binding";

interface CoreContexts {
	readonly actions: ActionMap;
	readonly contexts: Record<string, ContextConfig>;
}

export function assertValidContexts({ actions, contexts }: CoreContexts): void {
	for (const [contextName, config] of pairs(contexts)) {
		for (const [actionName, bindings] of pairs(config.bindings)) {
			assert(actions[actionName], `unknown action: ${actionName} in context ${contextName}`);
			assertValidBindings(bindings, actionName);
		}
	}
}
