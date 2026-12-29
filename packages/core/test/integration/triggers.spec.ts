import { describe, expect, it } from "@rbxts/jest-globals";

import { blocker, doubleTap, explicit, hold, implicit, tap } from "#src/index";

describe("trigger definitions", () => {
	it("should pair each trigger factory with its type", () => {
		expect.assertions(1);

		const press = tap({ threshold: 0.2 });
		const charge = hold({ attempting: 0.2, threshold: 0.5 });
		const dash = doubleTap({ window: 0.3 });

		expect([explicit(press), implicit(charge), blocker(dash)]).toStrictEqual([
			{ create: press, type: "explicit" },
			{ create: charge, type: "implicit" },
			{ create: dash, type: "blocker" },
		]);
	});
});
