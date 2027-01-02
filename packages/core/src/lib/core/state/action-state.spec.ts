import { afterThis } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionMap } from "../../actions/action-types";
import type { UpdateActionOptions } from "./action-state";
import { createActionState, createInertState } from "./action-state";

const TEST_ACTIONS = {
	cursor: { type: "ViewportPosition" as const },
	jump: { type: "Bool" as const },
	look: { type: "Direction3D" as const },
	move: { type: "Direction2D" as const },
	throttle: { type: "Direction1D" as const },
} satisfies ActionMap;

function createFrame(fields: Partial<UpdateActionOptions> = {}): UpdateActionOptions {
	return { action: "jump", deltaTime: 0.016, triggerState: "triggered", value: true, ...fields };
}

function createRestFrame(): UpdateActionOptions {
	return createFrame({ action: "move", triggerState: "none", value: Vector2.zero });
}

describe("action-state", () => {
	describe("createActionState", () => {
		describe("pressed", () => {
			it("should return true when triggerState is triggered", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should return false when value is true but triggerState is ongoing", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.pressed("jump")).toBeFalse();
			});
		});

		describe("justPressed", () => {
			it("should detect triggerState transition to triggered", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.justPressed("jump")).toBeTrue();

				internal.endFrame();
				internal.updateAction(createFrame());

				expect(state.justPressed("jump")).toBeFalse();
			});

			it("should return false when value is true but triggerState is ongoing", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.justPressed("jump")).toBeFalse();
			});

			it("should fire when triggerState transitions from ongoing to triggered", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.justPressed("jump")).toBeFalse();

				internal.endFrame();
				internal.updateAction(createFrame());

				expect(state.justPressed("jump")).toBeTrue();
			});
		});

		describe("justReleased", () => {
			it("should detect triggerState transition from triggered", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());
				internal.endFrame();
				internal.updateAction(createFrame({ triggerState: "none", value: false }));

				expect(state.justReleased("jump")).toBeTrue();

				internal.endFrame();
				internal.updateAction(createFrame({ triggerState: "none", value: false }));

				expect(state.justReleased("jump")).toBeFalse();
			});
		});

		describe("rawPressed", () => {
			it("should return true when raw value is true regardless of triggerState", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.rawPressed("jump")).toBeTrue();
			});
		});

		describe("rawJustPressed", () => {
			it("should detect raw value transition false to true", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.rawJustPressed("jump")).toBeTrue();

				internal.endFrame();
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.rawJustPressed("jump")).toBeFalse();
			});
		});

		describe("direction2d", () => {
			it("should return the stored Vector2", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const direction = new Vector2(0.5, -0.3);
				internal.updateAction(createFrame({ action: "move", value: direction }));

				expect(state.direction2d("move").X).toBeCloseTo(0.5);
				expect(state.direction2d("move").Y).toBeCloseTo(-0.3);
			});
		});

		describe("axis1d", () => {
			it("should return the stored number", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "throttle", value: 0.75 }));

				expect(state.axis1d("throttle")).toBe(0.75);
			});
		});

		describe("axis3d", () => {
			it("should return the stored Vector3", () => {
				expect.assertions(3);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const direction = new Vector3(1, 2, 3);
				internal.updateAction(createFrame({ action: "look", value: direction }));

				expect(state.axis3d("look").X).toBe(1);
				expect(state.axis3d("look").Y).toBe(2);
				expect(state.axis3d("look").Z).toBe(3);
			});
		});

		describe("triggered", () => {
			it("should return true when triggerState is triggered", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.triggered("jump")).toBeTrue();
			});
		});

		describe("ongoing", () => {
			it("should return true when triggerState is ongoing", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.ongoing("jump")).toBeTrue();
			});
		});

		describe("canceled", () => {
			it("should return true when triggerState is canceled", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "canceled" }));

				expect(state.canceled("jump")).toBeTrue();
			});
		});

		describe("claim", () => {
			it("should return true first time and set isClaimed", () => {
				expect.assertions(2);

				const [state] = createActionState(TEST_ACTIONS);

				expect(state.claim("jump")).toBeTrue();
				expect(state.isClaimed("jump")).toBeTrue();
			});

			it("should return false if already claimed", () => {
				expect.assertions(2);

				const [state] = createActionState(TEST_ACTIONS);
				state.claim("jump");

				expect(state.claim("jump")).toBeFalse();
				expect(state.isClaimed("jump")).toBeTrue();
			});
		});

		describe("isAvailable", () => {
			it("should be true when enabled and not claimed", () => {
				expect.assertions(1);

				const [state] = createActionState(TEST_ACTIONS);

				expect(state.isAvailable("jump")).toBeTrue();
			});

			it("should be false when disabled", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.setEnabled("jump", false);

				expect(state.isAvailable("jump")).toBeFalse();
			});
		});

		describe("isEnabled", () => {
			it("should default to true", () => {
				expect.assertions(1);

				const [state] = createActionState(TEST_ACTIONS);

				expect(state.isEnabled("jump")).toBeTrue();
			});

			it("should respect config.enabled", () => {
				expect.assertions(1);

				const [state] = createActionState({
					jump: { enabled: false, type: "Bool" as const },
				});

				expect(state.isEnabled("jump")).toBeFalse();
			});
		});

		describe("endFrame", () => {
			it("should shift current to previous so justPressed becomes false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.justPressed("jump")).toBeTrue();

				internal.endFrame();

				expect(state.justPressed("jump")).toBeFalse();
			});

			it("should reset claimed flags", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				state.claim("jump");

				expect(state.isClaimed("jump")).toBeTrue();

				internal.endFrame();

				expect(state.isClaimed("jump")).toBeFalse();
			});
		});

		describe("currentDuration", () => {
			it("should return accumulated duration", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());
				internal.updateAction(createFrame());

				expect(state.currentDuration("jump")).toBeCloseTo(0.032);
			});
		});

		describe("previousDuration", () => {
			it("should return previous trigger state duration", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));
				internal.updateAction(createFrame({ triggerState: "ongoing" }));
				internal.updateAction(createFrame());

				expect(state.previousDuration("jump")).toBeCloseTo(0.032);
			});
		});

		describe("axisBecameActive", () => {
			it("should detect Direction2D magnitude 0 to greater than 0", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(state.axisBecameActive("move")).toBeTrue();
			});

			it("should detect Direction1D magnitude 0 to greater than 0", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "throttle", value: 0.5 }));

				expect(state.axisBecameActive("throttle")).toBeTrue();
			});

			it("should detect Direction3D magnitude 0 to greater than 0", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "look", value: new Vector3(1, 0, 0) }));

				expect(state.axisBecameActive("look")).toBeTrue();
			});
		});

		describe("axisBecameInactive", () => {
			it("should detect magnitude greater than 0 to 0 transition", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));
				internal.endFrame();
				internal.updateAction(createRestFrame());

				expect(state.axisBecameInactive("move")).toBeTrue();
			});
		});

		describe("getValue", () => {
			it("should return the current value", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.getValue("jump")).toBeTrue();
			});

			it("should return the input of a Bool action before its trigger fires", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.getValue("jump")).toBeTrue();
				expect(state.pressed("jump")).toBeFalse();
			});
		});

		describe("position2d", () => {
			it("should return the stored Vector2", () => {
				expect.assertions(2);

				const actions = {
					cursor: { type: "ViewportPosition" as const },
				};
				const [state, internal] = createActionState(actions);
				const position = new Vector2(100, 200);
				internal.updateAction(createFrame({ action: "cursor", value: position }));

				expect(state.position2d("cursor").X).toBe(100);
				expect(state.position2d("cursor").Y).toBe(200);
			});
		});

		describe("claim-aware reads", () => {
			it("should suppress pressed and triggered", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.pressed("jump")).toBeTrue();
				expect(state.triggered("jump")).toBeTrue();

				state.claim("jump");

				expect(state.pressed("jump")).toBeFalse();
				expect(state.triggered("jump")).toBeFalse();
			});

			it("should suppress justPressed", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.justPressed("jump")).toBeTrue();

				state.claim("jump");

				expect(state.justPressed("jump")).toBeFalse();
			});

			it("should suppress justReleased", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());
				internal.endFrame();
				internal.updateAction(createFrame({ triggerState: "none", value: false }));

				expect(state.justReleased("jump")).toBeTrue();

				state.claim("jump");

				expect(state.justReleased("jump")).toBeFalse();
			});

			it("should suppress ongoing", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(state.ongoing("jump")).toBeTrue();

				state.claim("jump");

				expect(state.ongoing("jump")).toBeFalse();
			});

			it("should suppress canceled", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "canceled", value: false }));

				expect(state.canceled("jump")).toBeTrue();

				state.claim("jump");

				expect(state.canceled("jump")).toBeFalse();
			});

			it("should suppress axisBecameActive", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(state.axisBecameActive("move")).toBeTrue();

				state.claim("move");

				expect(state.axisBecameActive("move")).toBeFalse();
			});

			it("should suppress axisBecameInactive", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));
				internal.endFrame();
				internal.updateAction(createRestFrame());

				expect(state.axisBecameInactive("move")).toBeTrue();

				state.claim("move");

				expect(state.axisBecameInactive("move")).toBeFalse();
			});

			it("should return neutral false for a claimed Bool getValue", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.getValue("jump")).toBeTrue();

				state.claim("jump");

				expect(state.getValue("jump")).toBeFalse();
			});

			it("should return the neutral vector for a claimed Direction2D getValue", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(state.getValue("move")).toStrictEqual(new Vector2(1, 0));

				state.claim("move");

				expect(state.getValue("move")).toBe(Vector2.zero);
			});

			it("should return neutral 0 for a claimed axis1d", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "throttle", value: 0.5 }));

				expect(state.axis1d("throttle")).toBeCloseTo(0.5);

				state.claim("throttle");

				expect(state.axis1d("throttle")).toBe(0);
			});

			it("should return neutral zero vector for a claimed direction2d", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(state.direction2d("move")).toStrictEqual(new Vector2(1, 0));

				state.claim("move");

				expect(state.direction2d("move")).toBe(Vector2.zero);
			});

			it("should return neutral zero vector for a claimed axis3d", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ action: "look", value: new Vector3(1, 0, 0) }));

				expect(state.axis3d("look")).toStrictEqual(new Vector3(1, 0, 0));

				state.claim("look");

				expect(state.axis3d("look")).toBe(Vector3.zero);
			});

			it("should return neutral zero vector for a claimed position2d", () => {
				expect.assertions(2);

				const [state, internal] = createActionState({
					cursor: { type: "ViewportPosition" as const },
				});
				internal.updateAction(
					createFrame({ action: "cursor", value: new Vector2(100, 200) }),
				);

				expect(state.position2d("cursor")).toStrictEqual(new Vector2(100, 200));

				state.claim("cursor");

				expect(state.position2d("cursor")).toBe(Vector2.zero);
			});

			it("should return zero durations while claimed", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ triggerState: "ongoing" }));
				internal.updateAction(createFrame());

				expect(state.currentDuration("jump")).toBeCloseTo(0.016);
				expect(state.previousDuration("jump")).toBeCloseTo(0.016);

				state.claim("jump");

				expect(state.currentDuration("jump")).toBe(0);
				expect(state.previousDuration("jump")).toBe(0);
			});

			it("should not suppress rawPressed or rawJustPressed", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame());

				expect(state.rawPressed("jump")).toBeTrue();
				expect(state.rawJustPressed("jump")).toBeTrue();

				state.claim("jump");

				expect(state.rawPressed("jump")).toBeTrue();
				expect(state.rawJustPressed("jump")).toBeTrue();
			});

			it("should not suppress isClaimed or isEnabled", () => {
				expect.assertions(3);

				const [state] = createActionState(TEST_ACTIONS);
				state.claim("jump");

				expect(state.isClaimed("jump")).toBeTrue();
				expect(state.isEnabled("jump")).toBeTrue();
				expect(state.isAvailable("jump")).toBeFalse();
			});
		});

		describe("capture", () => {
			it("should let the holder read pressed and triggered while others read false", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());

				expect(token.pressed()).toBeTrue();
				expect(token.triggered()).toBeTrue();
				expect(state.pressed("jump")).toBeFalse();
				expect(state.triggered("jump")).toBeFalse();
			});

			it("should let the holder read justPressed while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());

				expect(token.justPressed()).toBeTrue();
				expect(state.justPressed("jump")).toBeFalse();
			});

			it("should let the holder read justReleased while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());
				internal.endFrame();
				internal.updateAction(createFrame({ triggerState: "none", value: false }));

				expect(token.justReleased()).toBeTrue();
				expect(state.justReleased("jump")).toBeFalse();
			});

			it("should let the holder read ongoing while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame({ triggerState: "ongoing" }));

				expect(token.ongoing()).toBeTrue();
				expect(state.ongoing("jump")).toBeFalse();
			});

			it("should let the holder read canceled while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame({ triggerState: "canceled", value: false }));

				expect(token.canceled()).toBeTrue();
				expect(state.canceled("jump")).toBeFalse();
			});

			it("should let the holder read axisBecameActive while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("move");
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(token.axisBecameActive()).toBeTrue();
				expect(state.axisBecameActive("move")).toBeFalse();
			});

			it("should let the holder read axisBecameInactive while others read false", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("move");
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));
				internal.endFrame();
				internal.updateAction(createRestFrame());

				expect(token.axisBecameInactive()).toBeTrue();
				expect(state.axisBecameInactive("move")).toBeFalse();
			});

			it("should let the holder read axis1d while others read neutral 0", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("throttle");
				internal.updateAction(createFrame({ action: "throttle", value: 0.75 }));

				expect(token.axis1d()).toBeCloseTo(0.75);
				expect(state.axis1d("throttle")).toBe(0);
			});

			it("should let the holder read direction2d while others read the neutral vector", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("move");
				internal.updateAction(createFrame({ action: "move", value: new Vector2(1, 0) }));

				expect(token.direction2d()).toStrictEqual(new Vector2(1, 0));
				expect(state.direction2d("move")).toBe(Vector2.zero);
			});

			it("should let the holder read axis3d while others read the neutral vector", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("look");
				internal.updateAction(createFrame({ action: "look", value: new Vector3(1, 2, 3) }));

				expect(token.axis3d()).toStrictEqual(new Vector3(1, 2, 3));
				expect(state.axis3d("look")).toBe(Vector3.zero);
			});

			it("should let the holder read position2d while others read the neutral vector", () => {
				expect.assertions(2);

				const [state, internal] = createActionState({
					cursor: { type: "ViewportPosition" as const },
				});
				const token = state.capture("cursor");
				internal.updateAction(
					createFrame({ action: "cursor", value: new Vector2(100, 200) }),
				);

				expect(token.position2d()).toStrictEqual(new Vector2(100, 200));
				expect(state.position2d("cursor")).toBe(Vector2.zero);
			});

			it("should let the holder read getValue while others read neutral", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());

				expect(token.getValue()).toBeTrue();
				expect(state.getValue("jump")).toBeFalse();
			});

			it("should let the holder read durations while others read 0", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame({ triggerState: "ongoing" }));
				internal.updateAction(createFrame());

				expect(token.currentDuration()).toBeCloseTo(0.016);
				expect(token.previousDuration()).toBeCloseTo(0.016);
				expect(state.currentDuration("jump")).toBe(0);
				expect(state.previousDuration("jump")).toBe(0);
			});

			it("should not suppress rawPressed or rawJustPressed while captured", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				state.capture("jump");
				internal.updateAction(createFrame());

				expect(state.rawPressed("jump")).toBeTrue();
				expect(state.rawJustPressed("jump")).toBeTrue();
			});

			it("should keep the hold across endFrame until released", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());
				internal.endFrame();
				internal.updateAction(createFrame());

				expect(token.pressed()).toBeTrue();
				expect(state.pressed("jump")).toBeFalse();
			});

			it("should restore normal reads on a clean release", () => {
				expect.assertions(2);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame({ value: false }));

				expect(state.pressed("jump")).toBeFalse();

				token.release();

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should treat double release as a no-op", () => {
				expect.assertions(1);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				token.release();
				token.release();
				internal.updateAction(createFrame());

				expect(state.pressed("jump")).toBeTrue();
			});

			it("should let the holder claim within the session", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				internal.updateAction(createFrame());

				expect(token.claim()).toBeTrue();
				expect(state.isClaimed("jump")).toBeTrue();

				expect(token.pressed()).toBeFalse();

				expect(token.claim()).toBeFalse();
			});

			it("should keep the capture after a claim clears at endFrame", () => {
				expect.assertions(3);

				const [state, internal] = createActionState(TEST_ACTIONS);
				const token = state.capture("jump");
				token.claim();
				internal.endFrame();
				internal.updateAction(createFrame());

				expect(state.isClaimed("jump")).toBeFalse();
				expect(token.pressed()).toBeTrue();
				expect(state.pressed("jump")).toBeFalse();
			});

			describe("lifo stacking", () => {
				it("should let a second capture succeed and shadow the first", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					expect(second.pressed()).toBeTrue();
					expect(first.pressed()).toBeFalse();
				});

				it("should let shadowed tokens read trigger and edge reads as inert", () => {
					expect.assertions(5);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					state.capture("jump");
					internal.updateAction(createFrame());

					expect(first.pressed()).toBeFalse();
					expect(first.triggered()).toBeFalse();
					expect(first.justPressed()).toBeFalse();
					expect(first.ongoing()).toBeFalse();
					expect(first.justReleased()).toBeFalse();
				});

				it("should let shadowed tokens read values and durations as inert", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					state.capture("jump");
					internal.updateAction(createFrame({ triggerState: "ongoing" }));
					internal.updateAction(createFrame());

					expect(first.getValue()).toBeFalse();
					expect(first.currentDuration()).toBe(0);
					expect(first.previousDuration()).toBe(0);
					expect(first.canceled()).toBeFalse();
				});

				it("should let only the top holder read real state", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					const third = state.capture("jump");
					internal.updateAction(createFrame());

					expect(third.pressed()).toBeTrue();
					expect(second.pressed()).toBeFalse();
					expect(first.pressed()).toBeFalse();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should restore the next holder in the same frame when the top releases cleanly", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame({ value: false }));

					expect(first.pressed()).toBeFalse();

					second.release();

					expect(first.pressed()).toBeTrue();

					expect(state.pressed("jump")).toBeFalse();
				});

				it("should keep the restored holder across the next frame boundary", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame({ value: false }));
					second.release();
					internal.endFrame();
					internal.updateAction(createFrame());

					expect(first.pressed()).toBeTrue();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should remove an out-of-order release silently, leaving the top holder unaffected", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					first.release();

					expect(second.pressed()).toBeTrue();
					expect(state.pressed("jump")).toBeFalse();

					second.release();

					expect(state.pressed("jump")).toBeFalse();
				});

				it("should treat double release of the top as a no-op that spares the holder beneath", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame({ value: false }));

					second.release();
					second.release();

					expect(first.pressed()).toBeTrue();
					expect(state.pressed("jump")).toBeFalse();

					first.release();

					expect(state.pressed("jump")).toBeTrue();
				});

				it("should return an independent token from each capture call", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame({ value: false }));

					expect(first).never.toBe(second);

					first.release();

					expect(state.pressed("jump")).toBeFalse();

					second.release();

					expect(state.pressed("jump")).toBeTrue();
				});
			});

			describe("debugCaptures", () => {
				function enableDevelopmentMode(): void {
					_G.__DEV__ = true;
					afterThis(() => {
						_G.__DEV__ = false;
					});
				}

				it("should return the stack bottom-to-top, top being the active holder", () => {
					expect.assertions(5);

					enableDevelopmentMode();

					const [state] = createActionState(TEST_ACTIONS, { debug: true });
					state.capture("jump", { debugLabel: "bottom" });
					const top = state.capture("jump", { debugLabel: "top" });

					const captures = state.debugCaptures("jump");
					const [bottomEntry, topEntry] = captures;
					assert(bottomEntry, "expected the first holder");
					assert(topEntry, "expected the second holder");

					expect(captures.size()).toBe(2);
					expect(bottomEntry.label).toBe("bottom");
					expect(topEntry.label).toBe("top");

					top.release();

					const remaining = state.debugCaptures("jump");
					const restoredEntry = remaining[0];
					assert(restoredEntry, "expected the restored holder");

					expect(remaining.size()).toBe(1);
					expect(restoredEntry.label).toBe("bottom");
				});

				it("should record an automatic traceback on each entry", () => {
					expect.assertions(3);

					enableDevelopmentMode();

					const [state] = createActionState(TEST_ACTIONS, { debug: true });
					state.capture("jump");

					const captures = state.debugCaptures("jump");
					const entry = captures[0];
					assert(entry, "expected the holder");

					expect(captures.size()).toBe(1);
					expect(entry.traceback === "").toBeFalse();

					expect(entry.label).toBeUndefined();
				});

				it("should return an empty stack when nothing is captured", () => {
					expect.assertions(1);

					enableDevelopmentMode();

					const [state] = createActionState(TEST_ACTIONS, { debug: true });

					expect(state.debugCaptures("jump").size()).toBe(0);
				});

				it("should return an empty stack without the debug flag", () => {
					expect.assertions(1);

					enableDevelopmentMode();

					const [state] = createActionState(TEST_ACTIONS);
					state.capture("jump", { debugLabel: "modal" });

					expect(state.debugCaptures("jump").size()).toBe(0);
				});

				it("should not report the drain as a holder", () => {
					expect.assertions(2);

					enableDevelopmentMode();

					const [state, internal] = createActionState(TEST_ACTIONS, { debug: true });
					const token = state.capture("jump", { debugLabel: "modal" });
					internal.updateAction(createFrame());
					token.release();

					expect(state.pressed("jump")).toBeFalse();
					expect(state.debugCaptures("jump").size()).toBe(0);
				});

				it("should report a holder that captured before development mode", () => {
					expect.assertions(1);

					_G.__DEV__ = false;
					const [state] = createActionState(TEST_ACTIONS, { debug: true });
					state.capture("jump", { debugLabel: "early" });

					enableDevelopmentMode();

					expect(state.debugCaptures("jump")).toStrictEqual([{ traceback: "" }]);
				});

				it("should return an empty stack when _G.__DEV__ is false", () => {
					expect.assertions(1);

					_G.__DEV__ = false;

					const [state] = createActionState(TEST_ACTIONS, { debug: true });
					state.capture("jump", { debugLabel: "modal" });

					expect(state.debugCaptures("jump").size()).toBe(0);
				});
			});

			describe("release drain", () => {
				it("should suppress capture-aware reads after a mid-press release until magnitude reaches zero", () => {
					expect.assertions(5);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					token.release();

					expect(state.pressed("jump")).toBeFalse();
					expect(state.justPressed("jump")).toBeFalse();
					expect(token.pressed()).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					expect(state.justReleased("jump")).toBeFalse();
				});

				it("should restore normal reads once the drain settles", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());
					token.release();
					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeTrue();
					expect(state.justPressed("jump")).toBeTrue();
				});

				it("should keep draining while a custom trigger leaves triggered but the value is non-zero", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					token.release();
					internal.endFrame();

					internal.updateAction(createFrame({ triggerState: "none" }));

					expect(state.pressed("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeFalse();
					expect(state.justPressed("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));
					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeTrue();
				});

				it("should let raw reads see through the drain", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					token.release();

					expect(state.rawPressed("jump")).toBeTrue();
					expect(state.rawJustPressed("jump")).toBeTrue();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.rawPressed("jump")).toBeTrue();
				});

				it("should let a capture acquired mid-drain read through immediately", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					token.release();

					const successor = state.capture("jump");

					expect(successor.pressed()).toBeTrue();
					expect(successor.getValue()).toBeTrue();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should start a fresh drain when a mid-drain capture releases while the press is live", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					token.release();

					const successor = state.capture("jump");
					successor.release();

					expect(state.pressed("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));
					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.pressed("jump")).toBeTrue();
				});

				it("should drain for a holder restored by a stack pop rather than synthesizing a press", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					second.release();

					expect(first.pressed()).toBeFalse();
					expect(first.justPressed()).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(first.pressed()).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					expect(first.justReleased()).toBeFalse();
				});

				it("should hand the restored holder fresh input once the drain settles", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());
					second.release();
					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(first.justPressed()).toBeTrue();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should terminate the drain for axis actions when the dead zone zeroes the value", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("move");
					internal.updateAction(
						createFrame({ action: "move", value: new Vector2(1, 0) }),
					);

					token.release();

					expect(state.direction2d("move")).toBe(Vector2.zero);

					internal.endFrame();
					internal.updateAction(createRestFrame());

					expect(state.axisBecameInactive("move")).toBeFalse();

					internal.endFrame();
					internal.updateAction(
						createFrame({ action: "move", value: new Vector2(0, 1) }),
					);

					expect(state.direction2d("move")).toStrictEqual(new Vector2(0, 1));
					expect(state.axisBecameActive("move")).toBeTrue();
				});

				it("should release a ViewportPosition capture cleanly instead of draining", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("cursor");
					internal.updateAction(
						createFrame({ action: "cursor", value: new Vector2(400, 300) }),
					);

					token.release();

					expect(state.position2d("cursor")).toStrictEqual(new Vector2(400, 300));

					internal.endFrame();
					internal.updateAction(
						createFrame({ action: "cursor", value: new Vector2(410, 300) }),
					);

					expect(state.position2d("cursor")).toStrictEqual(new Vector2(410, 300));
				});
			});

			describe("boundary cancel", () => {
				it("should cancel nobody when a capture acquires over a moved cursor", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(
						createFrame({ action: "cursor", value: new Vector2(400, 300) }),
					);

					state.capture("cursor");

					expect(state.canceled("cursor")).toBeFalse();

					internal.endFrame();
					internal.updateAction(
						createFrame({ action: "cursor", value: new Vector2(410, 300) }),
					);

					expect(state.canceled("cursor")).toBeFalse();
				});

				it("should cancel the gameplay reader for exactly one frame when a capture acquires mid-press", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeFalse();

					state.capture("jump");

					expect(state.canceled("jump")).toBeTrue();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeFalse();
				});

				it("should cancel the displaced holder for exactly one frame when a stacked capture shadows it", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					internal.updateAction(createFrame());

					expect(first.canceled()).toBeFalse();

					state.capture("jump");

					expect(first.canceled()).toBeTrue();

					expect(state.canceled("jump")).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(first.canceled()).toBeFalse();
				});

				it("should cancel a holder that releases mid-press for exactly one frame", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());

					expect(token.canceled()).toBeFalse();

					token.release();

					expect(token.canceled()).toBeTrue();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(token.canceled()).toBeFalse();
				});

				it("should cancel nothing when a capture acquires over a flat action", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					const token = state.capture("jump");

					expect(state.canceled("jump")).toBeFalse();
					expect(token.canceled()).toBeFalse();
				});

				it("should not cancel a shadowed token when a third capture stacks on top", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					state.capture("jump");

					expect(second.canceled()).toBeTrue();
					expect(first.canceled()).toBeFalse();
				});

				it("should not cancel the gameplay reader when a capture acquires mid-drain", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame());
					token.release();
					internal.endFrame();
					internal.updateAction(createFrame());

					state.capture("jump");

					expect(state.canceled("jump")).toBeFalse();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should not cancel a holder that releases cleanly", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const token = state.capture("jump");
					internal.updateAction(createFrame({ value: false }));

					token.release();

					expect(token.canceled()).toBeFalse();
					expect(state.canceled("jump")).toBeFalse();
				});

				it("should not cancel a shadowed token that releases out of order mid-press", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					first.release();

					expect(first.canceled()).toBeFalse();
					expect(second.canceled()).toBeFalse();
				});

				it("should not cancel the holder restored beneath a mid-press release", () => {
					expect.assertions(1);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					const second = state.capture("jump");
					internal.updateAction(createFrame());

					second.release();

					expect(first.canceled()).toBeFalse();
				});

				it("should let a claim eat the cancel like any other processed read", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());
					state.capture("jump");

					expect(state.canceled("jump")).toBeTrue();

					state.claim("jump");

					expect(state.canceled("jump")).toBeFalse();
				});

				it("should suppress a displaced holder's cancel when the action was already claimed", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					internal.updateAction(createFrame());
					first.claim();
					state.capture("jump");

					expect(first.canceled()).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(first.canceled()).toBeFalse();
				});

				it("should clear the slot at the frame reset even with no new input", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());
					state.capture("jump");

					expect(state.canceled("jump")).toBeTrue();

					internal.endFrame();

					expect(state.canceled("jump")).toBeFalse();
				});

				it("should let the last boundary win when two land in one frame", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					const first = state.capture("jump");
					internal.updateAction(createFrame());

					const second = state.capture("jump");

					expect(first.canceled()).toBeTrue();

					second.release();

					expect(second.canceled()).toBeTrue();
					expect(first.canceled()).toBeFalse();
				});

				it("should never synthesize justReleased at a boundary", () => {
					expect.assertions(4);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());
					const token = state.capture("jump");

					expect(state.justReleased("jump")).toBeFalse();

					token.release();

					expect(token.justReleased()).toBeFalse();
					expect(token.canceled()).toBeTrue();

					internal.endFrame();
					internal.updateAction(createFrame({ triggerState: "none", value: false }));

					expect(state.justReleased("jump")).toBeFalse();
				});

				it("should survive a frame reset when the boundary lands before the next update", () => {
					expect.assertions(3);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());

					state.capture("jump");
					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeTrue();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeFalse();
					expect(state.pressed("jump")).toBeFalse();
				});

				it("should not let an unrelated viewer's read consume the displaced reader's cancel", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());

					const token = state.capture("jump");

					expect(token.canceled()).toBeFalse();

					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeTrue();
				});

				it("should drop an unobserved boundary rather than holding it indefinitely", () => {
					expect.assertions(1);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());
					state.capture("jump");

					internal.endFrame();
					internal.updateAction(createFrame());
					internal.endFrame();
					internal.updateAction(createFrame());

					expect(state.canceled("jump")).toBeFalse();
				});

				it("should let a holder boundary overwrite the gameplay reader's cancel in one frame", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(createFrame());

					const first = state.capture("jump");
					state.capture("jump");

					expect(first.canceled()).toBeTrue();
					expect(state.canceled("jump")).toBeFalse();
				});

				it("should cancel the gameplay reader when a capture acquires over a deflected axis", () => {
					expect.assertions(2);

					const [state, internal] = createActionState(TEST_ACTIONS);
					internal.updateAction(
						createFrame({ action: "move", value: new Vector2(0, 1) }),
					);

					state.capture("move");

					expect(state.canceled("move")).toBeTrue();
					expect(state.axisBecameInactive("move")).toBeFalse();
				});
			});
		});

		describe("updateAction", () => {
			it("should reject a value that does not match the action's type", () => {
				expect.assertions(1);

				const [, internal] = createActionState(TEST_ACTIONS);
				const updateWithWrongKind = () => {
					internal.updateAction(createFrame({ value: new Vector2(1, 0) }));
				};

				expect(updateWithWrongKind).toThrow(
					'value written to "jump" does not match its action type "Bool"',
				);
			});
		});

		describe("durations", () => {
			it("should restart the duration when the trigger state changes", () => {
				expect.assertions(4);

				const [state, internal] = createActionState(TEST_ACTIONS);
				internal.updateAction(createFrame({ deltaTime: 1 }));
				internal.updateAction(createFrame({ deltaTime: 2 }));
				internal.updateAction(
					createFrame({ deltaTime: 4, triggerState: "none", value: false }),
				);

				expect(state.currentDuration("jump")).toBe(0);
				expect(state.previousDuration("jump")).toBe(3);

				internal.updateAction(
					createFrame({ deltaTime: 8, triggerState: "none", value: false }),
				);
				internal.updateAction(createFrame({ deltaTime: 16 }));

				expect(state.currentDuration("jump")).toBe(16);
				expect(state.previousDuration("jump")).toBe(0);
			});
		});

		describe("unknown actions", () => {
			it("should reject an action that the map does not hold", () => {
				expect.assertions(2);

				const [, internal] = createActionState(TEST_ACTIONS);

				expect(() => {
					internal.updateAction(createFrame({ action: "missing" }));
				}).toThrow("unknown action: missing");
				expect(() => {
					internal.setEnabled("missing", true);
				}).toThrow("unknown action: missing");
			});
		});
	});

	describe("createInertState", () => {
		it("should read each action as no input", () => {
			expect.assertions(1);

			const state = createInertState(TEST_ACTIONS);

			expect({
				axis1d: state.axis1d("throttle"),
				axis3d: state.axis3d("look"),
				axisBecameActive: state.axisBecameActive("move"),
				axisBecameInactive: state.axisBecameInactive("move"),
				canceled: state.canceled("jump"),
				currentDuration: state.currentDuration("jump"),
				debugCaptures: state.debugCaptures("jump"),
				direction2d: state.direction2d("move"),
				getValue: state.getValue("jump"),
				justPressed: state.justPressed("jump"),
				justReleased: state.justReleased("jump"),
				ongoing: state.ongoing("jump"),
				position2d: state.position2d("cursor"),
				pressed: state.pressed("jump"),
				previousDuration: state.previousDuration("jump"),
				rawJustPressed: state.rawJustPressed("jump"),
				rawPressed: state.rawPressed("jump"),
				triggered: state.triggered("jump"),
			}).toStrictEqual({
				axis1d: 0,
				axis3d: Vector3.zero,
				axisBecameActive: false,
				axisBecameInactive: false,
				canceled: false,
				currentDuration: 0,
				debugCaptures: [],
				direction2d: Vector2.zero,
				getValue: false,
				justPressed: false,
				justReleased: false,
				ongoing: false,
				position2d: Vector2.zero,
				pressed: false,
				previousDuration: 0,
				rawJustPressed: false,
				rawPressed: false,
				triggered: false,
			});
		});

		it("should have no action that is enabled, available or claimed", () => {
			expect.assertions(3);

			const state = createInertState(TEST_ACTIONS);

			expect(state.isEnabled("jump")).toBeFalse();
			expect(state.isAvailable("move")).toBeFalse();
			expect(state.isClaimed("jump")).toBeFalse();
		});

		it("should reject an action that the map does not hold", () => {
			expect.assertions(1);

			const state = createInertState<ActionMap>(TEST_ACTIONS);

			expect(() => state.triggered("missing")).toThrow("unknown action: missing");
		});
	});
});
