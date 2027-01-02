import { describe, expect, it } from "@rbxts/jest-globals";

import { doubleTap } from "./double-tap";

describe("doubleTap", () => {
	const deltaTime = 0.016;

	it("should return 'none' on first tap", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();

		expect(trigger.update(1, 0, deltaTime)).toBe("none");
	});

	it("should return 'triggered' on second tap within window", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, deltaTime);
		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("triggered");
	});

	it("should return 'none' if second tap is outside window", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0 })();

		trigger.update(1, 0, deltaTime);
		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("none");
	});

	it("should mint triggers with independent state", () => {
		expect.assertions(1);

		const create = doubleTap({ window: 0.5 });
		const first = create();
		first.update(1, 0, deltaTime);
		first.update(0, 0, deltaTime);

		expect(create().update(1, 0, deltaTime)).toBe("none");
	});

	it("should clear state on reset", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, deltaTime);
		trigger.reset!();

		expect(trigger.update(1, 0, deltaTime)).toBe("none");
	});

	it("should not count sustained holds as multiple taps", () => {
		expect.assertions(3);

		const trigger = doubleTap({ window: 0.5 })();

		expect(trigger.update(1, 0, deltaTime)).toBe("none");
		expect(trigger.update(1, 0, deltaTime)).toBe("none");
		expect(trigger.update(1, 0, deltaTime)).toBe("none");
	});

	it("should not trigger when the second tap comes at the end of the window", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, 0.25);
		trigger.update(0, 0, 0.25);

		expect(trigger.update(1, 0, 0.25)).toBe("none");
	});

	it("should need two more taps after it triggers", () => {
		expect.assertions(3);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, deltaTime);
		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("triggered");

		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("none");

		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("triggered");
	});

	it("should forget a released tap on reset", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, deltaTime);
		trigger.update(0, 0, deltaTime);
		trigger.reset!();

		expect(trigger.update(1, 0, deltaTime)).toBe("none");
	});

	it("should count a press that is still held after reset as the first tap", () => {
		expect.assertions(1);

		const trigger = doubleTap({ window: 0.5 })();
		trigger.update(1, 0, deltaTime);
		trigger.reset!();
		trigger.update(1, 0, deltaTime);
		trigger.update(0, 0, deltaTime);

		expect(trigger.update(1, 0, deltaTime)).toBe("triggered");
	});
});
