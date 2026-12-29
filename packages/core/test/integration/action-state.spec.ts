import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionState } from "#src/index";
import {
	bool,
	deadZone,
	defineActions,
	defineContexts,
	direction2d,
	FluxCore,
	hold,
	implicit,
} from "#src/index";

const FRAME_TIME = 0.25;

const actions = defineActions({
	charge: bool({ triggers: [implicit(hold({ attempting: 0, threshold: 0.5 }))] }),
	move: direction2d({ modifiers: [deadZone(0.2)] }),
});

const contexts = defineContexts({
	gameplay: { bindings: { charge: [Enum.KeyCode.E], move: [Enum.KeyCode.Thumbstick1] } },
});

interface TestPlayer {
	playFrame(input: { charge: boolean; move: Vector2 }): void;
	readonly state: ActionState<typeof actions>;
}

function createPlayer(): TestPlayer {
	const core = new FluxCore({ actions, contexts });
	const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });

	return {
		playFrame({ charge, move }) {
			core.simulateAction(handle, { action: "charge", state: charge });
			core.simulateAction(handle, { action: "move", state: move });
			core.update(FRAME_TIME);
		},
		state: core.getState(handle),
	};
}

describe("action state from the core", () => {
	it("should follow a hold from its start to its release", () => {
		expect.assertions(5);

		const player = createPlayer();
		const { state } = player;
		player.playFrame({ charge: true, move: Vector2.zero });

		expect(state.ongoing("charge")).toBeTrue();
		expect(state.rawJustPressed("charge")).toBeTrue();

		player.playFrame({ charge: true, move: Vector2.zero });

		expect(state.justPressed("charge")).toBeTrue();
		expect(state.previousDuration("charge")).toBe(FRAME_TIME);

		player.playFrame({ charge: false, move: Vector2.zero });

		expect(state.justReleased("charge")).toBeTrue();
	});

	it("should read the value after the modifiers", () => {
		expect.assertions(3);

		const player = createPlayer();
		const { state } = player;
		player.playFrame({ charge: false, move: new Vector2(0.1, 0) });

		expect(state.direction2d("move")).toBe(Vector2.zero);

		player.playFrame({ charge: false, move: new Vector2(1, 0) });

		expect(state.direction2d("move").X).toBeCloseTo(1);
		expect(state.axisBecameActive("move")).toBeTrue();
	});

	it("should let one reader claim a frame", () => {
		expect.assertions(4);

		const player = createPlayer();
		const { state } = player;
		player.playFrame({ charge: false, move: new Vector2(1, 0) });

		expect(state.claim("move")).toBeTrue();
		expect(state.claim("move")).toBeFalse();
		expect(state.direction2d("move")).toBe(Vector2.zero);

		player.playFrame({ charge: false, move: new Vector2(1, 0) });

		expect(state.direction2d("move").X).toBeCloseTo(1);
	});

	it("should take an action away from the other readers until the release settles", () => {
		expect.assertions(5);

		const player = createPlayer();
		const { state } = player;
		const token = state.capture("move");
		player.playFrame({ charge: false, move: new Vector2(1, 0) });

		expect(token.triggered()).toBeTrue();
		expect(state.triggered("move")).toBeFalse();

		token.release();

		expect(state.triggered("move")).toBeFalse();

		player.playFrame({ charge: false, move: Vector2.zero });
		player.playFrame({ charge: false, move: new Vector2(1, 0) });

		expect(state.triggered("move")).toBeTrue();
		expect(token.canceled()).toBeFalse();
	});
});
