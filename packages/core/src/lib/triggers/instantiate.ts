import type { TriggerInstance, TypedTrigger } from "./trigger-types";

export function instantiateTriggers(
	triggers: ReadonlyArray<TypedTrigger> = [],
): ReadonlyArray<TriggerInstance> {
	const instances = new Array<TriggerInstance>();
	for (const { create, type: triggerType } of triggers) {
		instances.push({ trigger: create(), type: triggerType });
	}

	return instances;
}

export function resetTriggers(triggers: ReadonlyArray<TriggerInstance>): void {
	for (const { trigger } of triggers) {
		trigger.reset?.();
	}
}
