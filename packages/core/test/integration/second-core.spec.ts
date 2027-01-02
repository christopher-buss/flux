import { afterThis } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { bool, defineActions, defineContexts } from "#src/index";

const FRAME_TIME = 1 / 60;
const FRAMES_TO_WARNING = 60;
const TEN_SECONDS = 600;

const actions = defineActions({ jump: bool() });
const contexts = defineContexts({ gameplay: { bindings: { jump: [Enum.KeyCode.Space] } } });

interface Updatable {
	update(deltaTime: number): void;
}

function createGame({ isDevelopment = true } = {}) {
	_G.__DEV__ = isDevelopment;
	const warned = jest.spyOn(jest.globalEnv, "warn");
	warned.mockImplementation(() => {});
	afterThis(() => {
		_G.__DEV__ = false;
		warned.mockRestore();
	});

	let flux!: typeof import("#src/index");
	jest.isolateModules(() => {
		flux = import("#src/index").expect();
	});
	return { createCore: () => new flux.FluxCore({ actions, contexts }), warned };
}

function runFrames(frames: number, ...cores: ReadonlyArray<Updatable>): void {
	for (const _ of $range(1, frames)) {
		for (const core of cores) {
			core.update(FRAME_TIME);
		}
	}
}

describe("a second core", () => {
	it("should give one warning when two cores run together", () => {
		expect.assertions(3);

		const { createCore, warned } = createGame();
		const first = createCore();
		const second = createCore();
		runFrames(FRAMES_TO_WARNING - 1, first, second);

		expect(warned).never.toHaveBeenCalled();

		runFrames(TEN_SECONDS, first, second, createCore());

		expect(warned).toHaveBeenCalledOnce();
		expect(warned.mock.calls[0]![0]).toStartWith("[flux] this game updates two cores");
	});

	it("should name the code that made each core", () => {
		expect.assertions(2);

		const { createCore, warned } = createGame();
		runFrames(FRAMES_TO_WARNING, createCore(), createCore());
		const [first, second] = tostring(warned.mock.calls[0]![0]).match(
			"First core made at:\n([^\n]+)\n.*Second core made at:\n([^\n]+)\n",
		);

		expect(first).toContain("createCore");
		expect(second).toContain("createCore");
	});

	it.each([0, 1, 30])(
		"should be silent when each new core replaces the old one after %d shared frames",
		(sharedFrames) => {
			expect.assertions(1);

			const { createCore, warned } = createGame();
			let live = createCore();
			for (const _ of $range(1, 20)) {
				const old = live;
				live = createCore();
				runFrames(sharedFrames, old, live);
				runFrames(TEN_SECONDS, live);
			}

			expect(warned).never.toHaveBeenCalled();
		},
	);

	it("should be silent when the loop of a destroyed core continues", () => {
		expect.assertions(1);

		const { createCore, warned } = createGame();
		const old = createCore();
		runFrames(1, old);
		old.destroy();
		runFrames(TEN_SECONDS, old, createCore());

		expect(warned).never.toHaveBeenCalled();
	});

	it("should be silent for several updates of one core in a frame", () => {
		expect.assertions(1);

		const { createCore, warned } = createGame();
		const core = createCore();
		runFrames(TEN_SECONDS, core, core, core);

		expect(warned).never.toHaveBeenCalled();
	});

	it("should be silent outside development mode", () => {
		expect.assertions(1);

		const { createCore, warned } = createGame({ isDevelopment: false });
		runFrames(TEN_SECONDS, createCore(), createCore());

		expect(warned).never.toHaveBeenCalled();
	});
});
