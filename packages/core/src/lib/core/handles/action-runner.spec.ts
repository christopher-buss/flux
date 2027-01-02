import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionConfig } from "../../actions/action-types";
import type { Modifier, ModifierContext } from "../../modifiers/modifier-types";
import type { InputHandle } from "../core-types";
import { ActionRunner } from "./action-runner";

const CONTEXT = {
	deltaTime: 0.25,
	handle: fromAny<InputHandle, number>(1),
} satisfies ModifierContext;

interface TriggerLog {
	readonly durations: Array<number>;
	resets: number;
}

function createRunner(config: Partial<ActionConfig> = {}): [ActionRunner, TriggerLog] {
	const log: TriggerLog = { durations: [], resets: 0 };
	const runner = new ActionRunner({
		triggers: [
			{
				create: () => {
					return {
						reset(): void {
							log.resets += 1;
						},
						update(_magnitude, duration): "ongoing" {
							log.durations.push(duration);
							return "ongoing";
						},
					};
				},
				type: "implicit",
			},
		],
		type: "Bool",
		...config,
	});
	return [runner, log];
}

describe("action-runner", () => {
	describe("process", () => {
		it("should run the modifiers with the frame context", () => {
			expect.assertions(1);

			const modifier = {
				modify(_value, { deltaTime }) {
					return fromAny(deltaTime);
				},
			} satisfies Modifier;
			const runner = new ActionRunner({ modifiers: [modifier], type: "Direction1D" });

			expect(runner.process(0.5, CONTEXT)).toStrictEqual({
				triggerState: "triggered",
				value: 0.25,
			});
		});

		it("should count held time and keep it for the release frame only", () => {
			expect.assertions(2);

			const [runner, log] = createRunner();
			for (const isHeld of [false, true, true, false, false, true]) {
				runner.process(isHeld, CONTEXT);
			}

			expect(log.durations).toStrictEqual([0, 0.25, 0.5, 0.5, 0, 0.25]);
			expect(log.resets).toBe(0);
		});

		it("should count from zero for a press that follows a release of one frame", () => {
			expect.assertions(1);

			const [runner, log] = createRunner();
			for (const isHeld of [true, true, false, true]) {
				runner.process(isHeld, CONTEXT);
			}

			expect(log.durations).toStrictEqual([0.25, 0.5, 0.5, 0.25]);
		});

		it("should count no held time for an idle position", () => {
			expect.assertions(1);

			const [runner, log] = createRunner({ type: "ViewportPosition" });
			for (const position of [new Vector2(-1, -1), new Vector2(0, 50), new Vector2(-1, -1)]) {
				runner.process(position, CONTEXT);
			}

			runner.process(new Vector2(-1, -1), CONTEXT);

			expect(log.durations).toStrictEqual([0, 0.25, 0.25, 0]);
		});
	});

	describe("reset", () => {
		it("should give the neutral value of the action type", () => {
			expect.assertions(2);

			const [button] = createRunner();
			const [stick] = createRunner({ type: "Direction2D" });

			expect(button.reset()).toStrictEqual({ triggerState: "none", value: false });
			expect(stick.reset()).toStrictEqual({ triggerState: "none", value: Vector2.zero });
		});

		it("should reset the triggers once after they ran", () => {
			expect.assertions(3);

			const [runner, log] = createRunner();
			runner.reset();

			expect(log.resets).toBe(0);

			runner.process(true, CONTEXT);
			runner.reset();
			runner.reset();

			expect(log.resets).toBe(1);

			runner.process(true, CONTEXT);
			runner.reset();

			expect(log.resets).toBe(2);
		});

		it("should forget the held time and the press", () => {
			expect.assertions(1);

			const [runner, log] = createRunner();
			runner.process(true, CONTEXT);
			runner.reset();
			runner.process(true, CONTEXT);
			runner.reset();
			runner.process(false, CONTEXT);

			expect(log.durations).toStrictEqual([0.25, 0.25, 0]);
		});
	});
});
