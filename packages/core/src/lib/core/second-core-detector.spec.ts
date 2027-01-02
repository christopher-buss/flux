import { afterThis } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { CoreUse } from "./second-core-detector";
import { SecondCoreDetector } from "./second-core-detector";

const TURNS_BEFORE_WARNING = 60;

function createTwoCores() {
	const warned = jest.spyOn(jest.globalEnv, "warn");
	warned.mockImplementation(() => {});
	afterThis(() => {
		warned.mockRestore();
	});

	const detector = new SecondCoreDetector();
	function takeTurns(turns: number, ...cores: ReadonlyArray<CoreUse>): void {
		for (const _ of $range(1, turns)) {
			for (const core of cores) {
				detector.update(core);
			}
		}
	}

	return {
		detector,
		first: detector.add("\nfirst.luau:1"),
		second: detector.add("\nsecond.luau:2"),
		takeTurns,
		warned,
	};
}

describe("second core detector", () => {
	it("should warn on turn 60 of the newer core and not before", () => {
		expect.assertions(3);

		const { first, second, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING - 1, first, second);

		expect(warned).never.toHaveBeenCalled();

		takeTurns(1, first, second);

		expect(warned).toHaveBeenCalledOnce();
		expect(warned).toHaveBeenCalledWith(
			"[flux] this game updates two cores. A handle works only with the core that made it, " +
				"and a claim, a capture or a sink in one core does not stop input in the other. " +
				"Make one core and share it. If the second core replaces the first, " +
				"call destroy on the first.\n" +
				"First core made at:\nfirst.luau:1\nSecond core made at:\nsecond.luau:2",
		);
	});

	it("should count only the turns that follow an older core", () => {
		expect.assertions(2);

		const { first, second, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING, second, first);

		expect(warned).never.toHaveBeenCalled();

		takeTurns(1, second);

		expect(warned).toHaveBeenCalledOnce();
	});

	it("should warn one time for many cores", () => {
		expect.assertions(1);

		const { detector, first, second, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING * 2, first, second, detector.add("\nthird.luau:3"));

		expect(warned).toHaveBeenCalledOnce();
	});

	it("should not add the turns of one core to the next one", () => {
		expect.assertions(1);

		const { detector, first, second, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING - 1, first, second);
		takeTurns(TURNS_BEFORE_WARNING - 1, second, detector.add("\nthird.luau:3"));

		expect(warned).never.toHaveBeenCalled();
	});

	it.each<["first" | "second"]>([["first"], ["second"]])(
		"should be silent when the %s core is destroyed and still updates",
		(name) => {
			expect.assertions(1);

			const cores = createTwoCores();
			cores[name].isDestroyed = true;
			cores.takeTurns(TURNS_BEFORE_WARNING, cores.first, cores.second);

			expect(cores.warned).never.toHaveBeenCalled();
		},
	);

	it("should not count a turn after a core that was destroyed since its update", () => {
		expect.assertions(1);

		const { first, second, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING - 1, first, second);
		takeTurns(1, first);
		first.isDestroyed = true;
		takeTurns(1, second);

		expect(warned).never.toHaveBeenCalled();
	});

	it("should not warn for many updates of one core", () => {
		expect.assertions(1);

		const { first, takeTurns, warned } = createTwoCores();
		takeTurns(TURNS_BEFORE_WARNING * 2, first);

		expect(warned).never.toHaveBeenCalled();
	});
});
