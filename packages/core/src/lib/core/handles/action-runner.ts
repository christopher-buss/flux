import type { ActionConfig } from "../../actions/action-types";
import type { ModifierContext } from "../../modifiers/modifier-types";
import { instantiateTriggers, resetTriggers } from "../../triggers/instantiate";
import type { TriggerInstance } from "../../triggers/trigger-types";
import type { PipelineResult } from "../pipeline";
import { processPipeline } from "../pipeline";
import type { ActionValueType } from "../state/value";
import { getMagnitude, getNeutralValue, neutralizeIdlePosition } from "../state/value";

export class ActionRunner {
	private readonly triggerInstances: ReadonlyArray<TriggerInstance>;

	private heldTime = 0;
	private isIdle = true;

	constructor(private readonly actionConfig: ActionConfig) {
		this.triggerInstances = instantiateTriggers(actionConfig.triggers);
	}

	public process(rawValue: ActionValueType, modifierContext: ModifierContext): PipelineResult {
		const { deltaTime } = modifierContext;
		const input = neutralizeIdlePosition(this.actionConfig.type, rawValue);
		this.isIdle = false;
		return processPipeline({
			actionConfig: this.actionConfig,
			deltaTime,
			duration: this.advanceHeldTime(getMagnitude(input) > 0, deltaTime),
			modifierContext,
			rawValue,
			triggerInstances: this.triggerInstances,
		});
	}

	public reset(): PipelineResult {
		this.heldTime = 0;
		if (!this.isIdle) {
			this.isIdle = true;
			resetTriggers(this.triggerInstances);
		}

		return { triggerState: "none", value: getNeutralValue(this.actionConfig.type) };
	}

	private advanceHeldTime(isHeld: boolean, deltaTime: number): number {
		const previous = this.heldTime;
		this.heldTime = isHeld ? previous + deltaTime : 0;
		return isHeld ? this.heldTime : previous;
	}
}
