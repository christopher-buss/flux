import { describe, expect, it } from "@rbxts/jest-globals";

import {
	deadZone,
	defineActions,
	defineContexts,
	direction1d,
	FluxCore,
	hold,
	implicit,
	negate,
	scale,
} from "#src/index";

const actions = defineActions({
	brake: direction1d({ modifiers: [negate()] }),
	throttle: direction1d({
		modifiers: [deadZone(0.2)],
		triggers: [implicit(hold({ attempting: 0.1, threshold: 0.5 }))],
	}),
	zoom: direction1d({
		modifiers: [scale(2)],
		triggers: [implicit(hold({ attempting: 0, threshold: 0 }))],
	}),
});

const contexts = defineContexts({
	vehicle: {
		bindings: {
			brake: [Enum.KeyCode.ButtonL2],
			throttle: [Enum.KeyCode.ButtonR2],
			zoom: [Enum.KeyCode.Thumbstick2],
		},
	},
});

function readAfterUpdate(action: keyof typeof actions, value: number) {
	const core = new FluxCore({ actions, contexts });
	const handle = core.register({ contexts: ["vehicle"], parent: new Instance("Folder") });
	core.simulateAction(handle, { action, state: value });
	core.update(0.6);
	const state = core.getState(handle);
	return { isTriggered: state.triggered(action), value: state.axis1d(action) };
}

describe("the modifiers and triggers of an action", () => {
	it("should hold only an input above the dead zone", () => {
		expect.assertions(2);

		expect(readAfterUpdate("throttle", 0.1).isTriggered).toBeFalse();
		expect(readAfterUpdate("throttle", 0.6).isTriggered).toBeTrue();
	});

	it("should give the scaled value to the trigger", () => {
		expect.assertions(2);

		expect(readAfterUpdate("zoom", 0.5)).toStrictEqual({ isTriggered: true, value: 1 });
		expect(readAfterUpdate("zoom", 0)).toStrictEqual({ isTriggered: false, value: 0 });
	});

	it("should trigger an input that a modifier negates", () => {
		expect.assertions(1);

		expect(readAfterUpdate("brake", 0.5)).toStrictEqual({ isTriggered: true, value: -0.5 });
	});
});
