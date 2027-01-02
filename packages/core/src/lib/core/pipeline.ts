import type { ActionConfig } from "../actions/action-types";
import type { ModifierContext } from "../modifiers/modifier-types";
import type { TriggerInstance, TriggerState } from "../triggers/trigger-types";
import type { ActionValueType } from "./state/value";
import { getMagnitude, neutralizeIdlePosition } from "./state/value";

export interface PipelineResult {
	triggerState: TriggerState;
	value: ActionValueType;
}

export interface PipelineOptions {
	readonly actionConfig: ActionConfig;
	readonly deltaTime: number;
	readonly duration: number;
	readonly modifierContext: ModifierContext;
	readonly rawValue: ActionValueType;
	readonly triggerInstances: ReadonlyArray<TriggerInstance>;
}

interface TriggerTally {
	hasImplicit: boolean;
	isBlocked: boolean;
	isExplicitMet: boolean;
	isImplicitMet: boolean;
	pendingState: TriggerState;
}

export function processPipeline(options: PipelineOptions): PipelineResult {
	const value = applyModifiers(options);
	const magnitude = getMagnitude(value);
	if (options.triggerInstances.isEmpty()) {
		return { triggerState: magnitude > 0 ? "triggered" : "none", value };
	}

	return { triggerState: resolveTally(evaluateTriggers(options, magnitude)), value };
}

function applyModifiers({
	actionConfig: { modifiers, type: kind },
	modifierContext,
	rawValue,
}: PipelineOptions): ActionValueType {
	if (kind === "Bool") {
		return rawValue;
	}

	const input = neutralizeIdlePosition(kind, rawValue);
	assert(!typeIs(input, "boolean"), "Bool actions cannot have modifiers");
	if (modifiers === undefined) {
		return input;
	}

	let value = input;
	for (const modifier of modifiers) {
		value = modifier.modify(value, modifierContext);
	}

	return value;
}

function evaluateTriggers(
	{ deltaTime, duration, triggerInstances }: PipelineOptions,
	magnitude: number,
): TriggerTally {
	const tally: TriggerTally = {
		hasImplicit: false,
		isBlocked: false,
		isExplicitMet: false,
		isImplicitMet: true,
		pendingState: "none",
	};

	for (const { trigger, type: triggerType } of triggerInstances) {
		const state = trigger.update(magnitude, duration, deltaTime);
		const isTriggered = state === "triggered";

		if (triggerType === "blocker") {
			tally.isBlocked ||= isTriggered;
			continue;
		}

		if (triggerType === "explicit") {
			tally.isExplicitMet ||= isTriggered;
		} else {
			tally.hasImplicit = true;
			tally.isImplicitMet &&= isTriggered;
		}

		if (!isTriggered && tally.pendingState === "none") {
			tally.pendingState = state;
		}
	}

	return tally;
}

function resolveTally(tally: TriggerTally): TriggerState {
	if (tally.isBlocked) {
		return "none";
	}

	if (tally.isExplicitMet || (tally.hasImplicit && tally.isImplicitMet)) {
		return "triggered";
	}

	return tally.pendingState;
}
