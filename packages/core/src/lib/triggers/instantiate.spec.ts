import { describe, expect, it } from "@rbxts/jest-globals";

import { instantiateTriggers, resetTriggers } from "./instantiate";
import type { Trigger, TriggerInstance } from "./trigger-types";

describe("instantiate", () => {
	describe("instantiateTriggers", () => {
		it("should make a new trigger for each call and keep its type and order", () => {
			expect.assertions(4);

			function create(): Trigger {
				return {
					update(): "none" {
						return "none";
					},
				};
			}

			const declared = [
				{ create, type: "implicit" as const },
				{ create, type: "blocker" as const },
			];
			const first = instantiateTriggers(declared);
			const second = instantiateTriggers(declared);

			expect(first.map(({ type: triggerType }) => triggerType)).toStrictEqual([
				"implicit",
				"blocker",
			]);
			expect(first[0]!.trigger.update(0, 0, 0)).toBe("none");
			expect(first[0]!.trigger).never.toBe(first[1]!.trigger);
			expect(first[0]!.trigger).never.toBe(second[0]!.trigger);
		});

		it("should make no trigger when the action declares none", () => {
			expect.assertions(1);

			expect(instantiateTriggers(undefined)).toStrictEqual([]);
		});
	});

	describe("resetTriggers", () => {
		it("should reset triggers that keep state and skip those that do not", () => {
			expect.assertions(1);

			let resets = 0;
			const triggers: ReadonlyArray<TriggerInstance> = [
				{
					trigger: {
						update(): "none" {
							return "none";
						},
					},
					type: "explicit",
				},
				{
					trigger: {
						reset(): void {
							resets += 1;
						},
						update(): "none" {
							return "none";
						},
					},
					type: "explicit",
				},
			];

			resetTriggers(triggers);

			expect(resets).toBe(1);
		});
	});
});
