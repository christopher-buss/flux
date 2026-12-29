import { describe, expect, it } from "@rbxts/jest-globals";

import {
	bool,
	deadZone,
	defineActions,
	defineContexts,
	direction1d,
	direction2d,
	direction3d,
	explicit,
	position2d,
	tap,
} from "#src/index";

describe("definitions", () => {
	it("should define an action of each type", () => {
		expect.assertions(1);

		const actions = defineActions({
			aim: position2d(),
			fly: direction3d(),
			jump: bool(),
			move: direction2d(),
			throttle: direction1d(),
		});

		expect(actions).toStrictEqual({
			aim: { type: "ViewportPosition" },
			fly: { type: "Direction3D" },
			jump: { type: "Bool" },
			move: { type: "Direction2D" },
			throttle: { type: "Direction1D" },
		});
	});

	it("should give an action its modifiers and triggers", () => {
		expect.assertions(3);

		const stick = deadZone(0.1);
		const press = explicit(tap({ threshold: 0.2 }));

		const { attack } = defineActions({
			attack: bool({ modifiers: [stick], triggers: [press] }),
		});

		expect(attack.type).toBe("Bool");
		expect(attack.modifiers).toStrictEqual([stick]);
		expect(attack.triggers).toStrictEqual([press]);
	});

	it("should keep the bindings, priority and sink of a context", () => {
		expect.assertions(1);

		const contexts = defineContexts({
			menu: {
				bindings: { confirm: [Enum.KeyCode.Return, { keyCode: Enum.KeyCode.ButtonA }] },
				priority: 2000,
				sink: true,
			},
		});

		expect(contexts).toStrictEqual({
			menu: {
				bindings: { confirm: [Enum.KeyCode.Return, { keyCode: Enum.KeyCode.ButtonA }] },
				priority: 2000,
				sink: true,
			},
		});
	});
});
