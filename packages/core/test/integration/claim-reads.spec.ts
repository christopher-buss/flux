import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionState } from "#src/index";
import { bool, defineActions, defineContexts, FluxCore } from "#src/index";

const FRAME_TIME = 0.016;

const actions = defineActions({ jump: bool() });
const contexts = defineContexts({
	gameplay: {
		bindings: { jump: [Enum.KeyCode.Space] },
		priority: 0,
	},
});

function didConsumeJump(state: ActionState<typeof actions>): boolean {
	return state.justPressed("jump") && state.claim("jump");
}

function pressJump() {
	const core = new FluxCore({ actions, contexts });
	const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
	core.simulateAction(handle, { action: "jump", value: true });
	core.update(FRAME_TIME);

	return { core, handle, state: core.getState(handle) };
}

describe("claim-aware reads", () => {
	it("should let the first consumer win and leave the second inert", () => {
		expect.assertions(3);

		const { state } = pressJump();
		const didFirstConsume = didConsumeJump(state);
		const didSecondConsume = didConsumeJump(state);

		expect(didFirstConsume).toBeTrue();
		expect(didSecondConsume).toBeFalse();
		expect(state.pressed("jump")).toBeFalse();
	});

	it("should make the action readable again on the next frame", () => {
		expect.assertions(2);

		const { core, handle, state } = pressJump();
		state.claim("jump");

		expect(state.pressed("jump")).toBeFalse();

		core.simulateAction(handle, { action: "jump", value: true });
		core.update(FRAME_TIME);

		expect(state.pressed("jump")).toBeTrue();
	});

	it("should wipe a claim made before update", () => {
		expect.assertions(2);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
		const state = core.getState(handle);
		state.claim("jump");

		expect(state.isClaimed("jump")).toBeTrue();

		core.simulateAction(handle, { action: "jump", value: true });
		core.update(FRAME_TIME);

		expect(state.isClaimed("jump")).toBeFalse();
	});

	it("should show an unclaimed release frame after a claimed press frame", () => {
		expect.assertions(2);

		const { core, state } = pressJump();
		state.claim("jump");

		expect(state.justPressed("jump")).toBeFalse();

		core.update(FRAME_TIME);

		expect(state.justReleased("jump")).toBeTrue();
	});
});
