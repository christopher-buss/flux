import type { ActionState, ContextConfig } from "@rbxts/flux";
import {
	bool,
	defineActions,
	defineContexts,
	direction1d,
	direction2d,
	direction3d,
	hold,
	implicit,
	position2d,
	tap,
} from "@rbxts/flux";

export const FRAME_TIME = 0.016;
export const TAP_THRESHOLD = 0.2;
export const HOLD_THRESHOLD = 0.5;

export const TEST_ACTIONS = defineActions({
	charge: bool({
		triggers: [implicit(hold({ attempting: 0.1, threshold: HOLD_THRESHOLD }))],
	}),
	confirm: bool(),
	dash: bool({ triggers: [implicit(tap({ threshold: TAP_THRESHOLD }))] }),
	fly: direction3d(),
	interact: bool(),
	jump: bool(),
	look: position2d(),
	move: direction2d(),
	throttle: direction1d(),
});

export const TEST_CONTEXTS = defineContexts({
	gameplay: {
		bindings: {
			charge: [Enum.KeyCode.E],
			dash: [Enum.KeyCode.Q],
			fly: [Enum.KeyCode.F],
			interact: [Enum.KeyCode.T],
			jump: [Enum.KeyCode.Space],
			look: [Enum.KeyCode.M],
			move: [Enum.KeyCode.W],
			throttle: [Enum.KeyCode.R],
		},
		priority: 0,
	},
	menu: {
		bindings: { jump: [Enum.KeyCode.Return] },
		priority: 1,
	},
	ui: {
		bindings: { confirm: [Enum.KeyCode.Return] },
		priority: 10,
		sink: true,
	},
}) satisfies Record<string, ContextConfig>;

export type TestActions = typeof TEST_ACTIONS;
export type TestContexts = keyof typeof TEST_CONTEXTS;
export type TestActionState = ActionState<TestActions>;
