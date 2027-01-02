import { fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { ActionConfig } from "../actions/action-types";
import type { Modifier, ModifierContext } from "../modifiers/modifier-types";
import type { Trigger, TriggerInstance, TriggerState } from "../triggers/trigger-types";
import type { InputHandle } from "./core-types";
import type { PipelineOptions } from "./pipeline";
import { processPipeline } from "./pipeline";

const MODIFIER_CONTEXT = {
	deltaTime: 0.016,
	handle: fromAny<InputHandle, number>(0),
} satisfies ModifierContext;

function createOptions(
	options: Partial<PipelineOptions> & Pick<PipelineOptions, "actionConfig" | "rawValue">,
): PipelineOptions {
	return {
		deltaTime: 0.016,
		duration: 0,
		modifierContext: MODIFIER_CONTEXT,
		triggerInstances: [],
		...options,
	};
}

function mockTrigger(returnState: TriggerState): Trigger {
	return {
		update(): TriggerState {
			return returnState;
		},
	};
}

function createTriggerInstance(
	triggerKind: TriggerInstance["type"],
	returnState: TriggerState,
): TriggerInstance {
	return { trigger: mockTrigger(returnState), type: triggerKind };
}

const doubleModifier = {
	modify(value: never): never {
		if (typeIs(value, "number")) {
			return fromAny(value * 2);
		}

		return value;
	},
} satisfies Modifier;

const incrementModifier = {
	modify(value: never): never {
		if (typeIs(value, "number")) {
			return fromAny((value as number) + 1);
		}

		return value;
	},
} satisfies Modifier;

describe("processPipeline", () => {
	it("should pass value through with no modifiers or triggers, triggered when magnitude > 0", () => {
		expect.assertions(2);

		const config = { type: "Direction1D" } satisfies ActionConfig;
		const result = processPipeline(createOptions({ actionConfig: config, rawValue: 5 }));

		expect(result.value).toBe(5);
		expect(result.triggerState).toBe("triggered");
	});

	it("should apply a single modifier to transform the value", () => {
		expect.assertions(1);

		const config = {
			modifiers: [doubleModifier],
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(createOptions({ actionConfig: config, rawValue: 3 }));

		expect(result.value).toBe(6);
	});

	it("should chain multiple modifiers in order", () => {
		expect.assertions(1);

		const config = {
			modifiers: [doubleModifier, incrementModifier],
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(createOptions({ actionConfig: config, rawValue: 3 }));

		expect(result.value).toBe(7);
	});

	it("should trigger when a single implicit trigger returns triggered", () => {
		expect.assertions(1);

		const triggers = [createTriggerInstance("implicit", "triggered")];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("triggered");
	});

	it("should trigger when a single explicit trigger returns triggered", () => {
		expect.assertions(1);

		const triggers = [createTriggerInstance("explicit", "triggered")];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("triggered");
	});

	it("should return none when a blocker trigger returns triggered", () => {
		expect.assertions(1);

		const triggers = [createTriggerInstance("blocker", "triggered")];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("none");
	});

	it("should trigger when explicit returns triggered even if implicit returns none", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("implicit", "none"),
			createTriggerInstance("explicit", "triggered"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("triggered");
	});

	it("should compute magnitude as 0 or 1 for bool actions", () => {
		expect.assertions(2);

		const config = { type: "Bool" } satisfies ActionConfig;

		const resultTrue = processPipeline(createOptions({ actionConfig: config, rawValue: true }));

		expect(resultTrue.triggerState).toBe("triggered");

		const resultFalse = processPipeline(
			createOptions({ actionConfig: config, rawValue: false }),
		);

		expect(resultFalse.triggerState).toBe("none");
	});

	it("should compute magnitude as vector length for axis actions", () => {
		expect.assertions(1);

		const config = { type: "Direction2D" } satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: new Vector2(3, 4) }),
		);

		expect(result.triggerState).toBe("triggered");
	});

	it("should give the modifiers the neutral value of an idle position", () => {
		expect.assertions(1);

		const received = new Array<defined>();
		const recordModifier = {
			modify(value: never): never {
				received.push(value);
				return value;
			},
		} satisfies Modifier;
		const config = {
			modifiers: [recordModifier],
			type: "ViewportPosition",
		} satisfies ActionConfig;
		processPipeline(createOptions({ actionConfig: config, rawValue: new Vector2(-1, -1) }));

		expect(received).toStrictEqual([Vector2.zero]);
	});

	it("should not trigger an idle position", () => {
		expect.assertions(1);

		const config = { type: "ViewportPosition" } satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: new Vector2(-1, -1) }),
		);

		expect(result).toStrictEqual({ triggerState: "none", value: Vector2.zero });
	});

	it("should return none state when no triggers and zero magnitude", () => {
		expect.assertions(1);

		const config = { type: "Bool" } satisfies ActionConfig;
		const result = processPipeline(createOptions({ actionConfig: config, rawValue: false }));

		expect(result.triggerState).toBe("none");
	});

	it("should skip modifiers for bool actions", () => {
		expect.assertions(1);

		const config = {
			modifiers: [doubleModifier],
			type: "Bool",
		} satisfies ActionConfig;
		const result = processPipeline(createOptions({ actionConfig: config, rawValue: true }));

		expect(result.value).toBeTrue();
	});

	it("should require all implicit triggers to pass", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("implicit", "triggered"),
			createTriggerInstance("implicit", "none"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("none");
	});

	it("should propagate ongoing state", () => {
		expect.assertions(1);

		const triggers = [createTriggerInstance("implicit", "ongoing")];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("ongoing");
	});

	it("should propagate canceled state", () => {
		expect.assertions(1);

		const triggers = [createTriggerInstance("implicit", "canceled")];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("canceled");
	});

	it("should let blocker override explicit trigger", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("blocker", "triggered"),
			createTriggerInstance("explicit", "triggered"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("none");
	});

	it("should short-circuit multiple blockers after first triggered", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("blocker", "triggered"),
			createTriggerInstance("blocker", "triggered"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("none");
	});

	it("should short-circuit multiple explicit triggers after first triggered", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("explicit", "triggered"),
			createTriggerInstance("explicit", "triggered"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("triggered");
	});

	it("should short-circuit implicit when one is not triggered", () => {
		expect.assertions(1);

		const triggers = [
			createTriggerInstance("implicit", "none"),
			createTriggerInstance("implicit", "triggered"),
		];
		const config = {
			type: "Direction1D",
		} satisfies ActionConfig;
		const result = processPipeline(
			createOptions({ actionConfig: config, rawValue: 5, triggerInstances: triggers }),
		);

		expect(result.triggerState).toBe("none");
	});

	it("should give the modifier context to each modifier", () => {
		expect.assertions(1);

		const [modify, modifyFunc] = jest.fn<number, [Modifier, number, ModifierContext]>(() => 0);
		const modifier = fromAny<Modifier, unknown>({ modify: modifyFunc });
		processPipeline(
			createOptions({
				actionConfig: { modifiers: [modifier], type: "Direction1D" },
				rawValue: 5,
			}),
		);

		expect(modify).toHaveBeenCalledWith(modifier, 5, MODIFIER_CONTEXT);
	});

	it("should reject a boolean value for an action that is not Bool", () => {
		expect.assertions(1);

		expect(() => {
			processPipeline(
				createOptions({ actionConfig: { type: "Direction1D" }, rawValue: true }),
			);
		}).toThrow("Bool actions cannot have modifiers");
	});

	it("should update every trigger with the modified magnitude, even below a blocker", () => {
		expect.assertions(1);

		const updates = new Array<ReadonlyArray<number>>();
		const trigger = {
			update(...measures): TriggerState {
				updates.push(measures);
				return "triggered";
			},
		} satisfies Trigger;
		processPipeline(
			createOptions({
				actionConfig: { modifiers: [doubleModifier], type: "Direction1D" },
				duration: 0.5,
				rawValue: -2,
				triggerInstances: [
					{ trigger, type: "blocker" },
					{ trigger, type: "blocker" },
					{ trigger, type: "explicit" },
					{ trigger, type: "explicit" },
					{ trigger, type: "implicit" },
					{ trigger, type: "implicit" },
				],
			}),
		);

		expect(updates).toStrictEqual([
			[4, 0.5, 0.016],
			[4, 0.5, 0.016],
			[4, 0.5, 0.016],
			[4, 0.5, 0.016],
			[4, 0.5, 0.016],
			[4, 0.5, 0.016],
		]);
	});

	it.each<[string, TriggerState, Array<[TriggerInstance["type"], TriggerState]>]>([
		[
			"keep the first pending state",
			"canceled",
			[
				["implicit", "canceled"],
				["implicit", "ongoing"],
			],
		],
		["pass the state of an explicit trigger", "ongoing", [["explicit", "ongoing"]]],
		["ignore the state of a blocker that does not fire", "none", [["blocker", "ongoing"]]],
		[
			"block after one of several blockers fires",
			"none",
			[
				["blocker", "triggered"],
				["blocker", "none"],
				["explicit", "triggered"],
			],
		],
		[
			"fire after one of several explicit triggers fires",
			"triggered",
			[
				["explicit", "triggered"],
				["explicit", "none"],
			],
		],
		[
			"wait when only the last implicit trigger passes",
			"ongoing",
			[
				["implicit", "ongoing"],
				["implicit", "triggered"],
			],
		],
		["not fire for an explicit trigger that misses", "none", [["explicit", "none"]]],
	])("should %s", (_, expected, triggers) => {
		expect.assertions(1);

		const result = processPipeline(
			createOptions({
				actionConfig: { type: "Direction1D" },
				rawValue: 5,
				triggerInstances: triggers.map(([triggerKind, state]) => {
					return createTriggerInstance(triggerKind, state);
				}),
			}),
		);

		expect(result.triggerState).toBe(expected);
	});
});
