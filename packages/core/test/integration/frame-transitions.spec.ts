import { describe, expect, it } from "@rbxts/jest-globals";

import {
	bool,
	defineActions,
	defineContexts,
	direction2d,
	FluxCore,
	hold,
	implicit,
} from "#src/index";

const FRAME_TIME = 0.016;

const actions = defineActions({
	holdJump: bool({
		triggers: [implicit(hold({ attempting: 0, threshold: 0.5 }))],
	}),
	jump: bool(),
	move: direction2d(),
});

const contexts = defineContexts({
	gameplay: {
		bindings: {
			holdJump: [Enum.KeyCode.F],
			jump: [Enum.KeyCode.Space],
			move: [Enum.KeyCode.W],
		},
		priority: 0,
	},
});

function createMovingCore() {
	const core = new FluxCore({ actions, contexts });
	const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
	core.simulateAction(handle, { action: "move", state: new Vector2(1, 0) });
	core.update(FRAME_TIME);
	return { core, handle };
}

function createJumpingCore() {
	const core = new FluxCore({ actions, contexts });
	const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
	core.simulateAction(handle, { action: "jump", state: true });
	core.update(FRAME_TIME);
	return { core, handle };
}

describe("frame transitions", () => {
	it("should detect justPressed after update", () => {
		expect.assertions(1);

		const { core, handle } = createJumpingCore();

		expect(core.getState(handle).justPressed("jump")).toBeTrue();
	});

	it("should not detect justPressed on second frame when held", () => {
		expect.assertions(1);

		const { core, handle } = createJumpingCore();
		core.simulateAction(handle, { action: "jump", state: true });
		core.update(FRAME_TIME);

		expect(core.getState(handle).justPressed("jump")).toBeFalse();
	});

	it("should detect justReleased after update", () => {
		expect.assertions(1);

		const { core, handle } = createJumpingCore();
		core.update(FRAME_TIME);

		expect(core.getState(handle).justReleased("jump")).toBeTrue();
	});

	it("should not detect justPressed during hold trigger ongoing phase", () => {
		expect.assertions(2);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
		core.simulateAction(handle, { action: "holdJump", state: true });
		core.update(0.1);

		expect(core.getState(handle).justPressed("holdJump")).toBeFalse();

		core.simulateAction(handle, { action: "holdJump", state: true });
		core.update(0.5);

		expect(core.getState(handle).justPressed("holdJump")).toBeTrue();
	});

	it("should detect axisBecameActive after update", () => {
		expect.assertions(1);

		const { core, handle } = createMovingCore();

		expect(core.getState(handle).axisBecameActive("move")).toBeTrue();
	});

	it("should detect axisBecameInactive after update", () => {
		expect.assertions(1);

		const { core, handle } = createMovingCore();
		core.update(FRAME_TIME);

		expect(core.getState(handle).axisBecameInactive("move")).toBeTrue();
	});
});
