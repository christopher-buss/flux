import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { ActionConfig } from "../actions/action-types";
import type { ModifierContext } from "../modifiers/modifier-types";
import type { TriggerState } from "../triggers/trigger-types";
import type { PipelineOptions, PipelineResult } from "./pipeline";
import { processPipeline } from "./pipeline";
import type { ActionValueType } from "./state/value";

describe("pipeline", () => {
	describe("processPipeline", () => {
		it("should accept PipelineOptions and return PipelineResult", () => {
			expectTypeOf(processPipeline).parameter(0).toEqualTypeOf<PipelineOptions>();
			expectTypeOf(processPipeline).returns.toEqualTypeOf<PipelineResult>();
		});
	});

	describe("PipelineOptions", () => {
		it("should have all required fields", () => {
			expectTypeOf<PipelineOptions>().toHaveProperty("actionConfig");
			expectTypeOf<PipelineOptions>().toHaveProperty("deltaTime");
			expectTypeOf<PipelineOptions>().toHaveProperty("duration");
			expectTypeOf<PipelineOptions>().toHaveProperty("modifierContext");
			expectTypeOf<PipelineOptions>().toHaveProperty("rawValue");
			expectTypeOf<PipelineOptions>().toHaveProperty("triggerInstances");
		});

		it("should type actionConfig as ActionConfig", () => {
			expectTypeOf<PipelineOptions["actionConfig"]>().toEqualTypeOf<ActionConfig>();
		});

		it("should type modifierContext as ModifierContext", () => {
			expectTypeOf<PipelineOptions["modifierContext"]>().toEqualTypeOf<ModifierContext>();
		});

		it("should type rawValue as ActionValueType", () => {
			expectTypeOf<PipelineOptions["rawValue"]>().toEqualTypeOf<ActionValueType>();
		});

		it("should type deltaTime and duration as number", () => {
			expectTypeOf<PipelineOptions["deltaTime"]>().toEqualTypeOf<number>();
			expectTypeOf<PipelineOptions["duration"]>().toEqualTypeOf<number>();
		});
	});

	describe("PipelineResult", () => {
		it("should have triggerState and value fields", () => {
			expectTypeOf<PipelineResult>().toHaveProperty("triggerState");
			expectTypeOf<PipelineResult>().toHaveProperty("value");
		});

		it("should type triggerState as TriggerState", () => {
			expectTypeOf<PipelineResult["triggerState"]>().toEqualTypeOf<TriggerState>();
		});

		it("should type value as ActionValueType", () => {
			expectTypeOf<PipelineResult["value"]>().toEqualTypeOf<ActionValueType>();
		});
	});
});
