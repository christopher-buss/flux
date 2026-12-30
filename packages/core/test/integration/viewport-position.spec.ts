import { describe, expect, it } from "@rbxts/jest-globals";

import { defineActions, defineContexts, FluxCore, position2d } from "#src/index";

const actions = defineActions({ aim: position2d() });
const contexts = defineContexts({ gameplay: { bindings: { aim: [{ pointerIndex: 1 }] } } });

describe("viewport position", () => {
	it("should read an action with no pointer position as no input", () => {
		expect.assertions(3);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
		core.update(0.25);
		core.update(0.25);
		const state = core.getState(handle);

		expect(state.triggered("aim")).toBeFalse();
		expect(state.currentDuration("aim")).toBe(0);
		expect(state.position2d("aim")).toStrictEqual(core.getNeutralValue("aim"));
	});

	it.each([new Vector2(0, 50), new Vector2(100, 0), new Vector2(-1, 50)])(
		"should trigger at the position %s",
		(position) => {
			expect.assertions(2);

			const core = new FluxCore({ actions, contexts });
			const handle = core.register({
				contexts: ["gameplay"],
				parent: new Instance("Folder"),
			});
			core.simulateAction(handle, { action: "aim", value: position });
			core.update(0.25);

			expect(core.getState(handle).triggered("aim")).toBeTrue();
			expect(core.getState(handle).position2d("aim")).toStrictEqual(position);
		},
	);
});
