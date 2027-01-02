import { afterEach, beforeEach } from "@rbxts/jest-globals";

/** Cleanup that {@link afterThis} runs after the test, sync or async. */
export type AfterThisCallback = (() => Promise<void>) | (() => void);

interface TestHooks {
	readonly afterEach: (hook: () => Promise<void>) => void;
	readonly beforeEach: (hook: () => void) => void;
}

export function createAfterThis(hooks: TestHooks): (callback: AfterThisCallback) => void {
	let pendingCallbacks: Array<AfterThisCallback> | undefined;

	hooks.beforeEach(() => {
		pendingCallbacks = [];
	});

	hooks.afterEach(async () => {
		const callbacks = pendingCallbacks;
		let firstError: unknown;
		let callback = callbacks?.pop();
		while (callback) {
			try {
				await callback();
			} catch (err) {
				firstError ??= err;
			}

			callback = callbacks?.pop();
		}

		if (pendingCallbacks === callbacks) {
			pendingCallbacks = undefined;
		}

		if (firstError !== undefined) {
			error(firstError, 0);
		}
	});

	return (callback) => {
		assert(pendingCallbacks, "You can only use afterThis inside a test!");
		pendingCallbacks.push(callback);
	};
}

/* eslint-disable jest/no-hooks -- `afterThis` runs on the hooks of each spec that imports it. */
/**
 * Queues a cleanup callback that runs after the current test.
 *
 * The callbacks run in reverse order, one at a time, so a factory function can
 * own both its setup and its teardown.
 *
 * @example
 *
 * ```ts
 * it("should connect to an event", () => {
 * 	expect.assertions(1);
 *
 * 	const connection = signal.Connect(jest.fn());
 * 	afterThis(() => {
 * 		connection.Disconnect();
 * 	});
 *
 * 	expect(connection.Connected).toBe(true);
 * });
 * ```
 *
 * @see https://github.com/christopher-buss/rbxts-jest-utils/blob/main/src/after-this.ts
 * @param callback - The cleanup to run.
 * @throws When no test is running.
 */
export const afterThis: (callback: AfterThisCallback) => void = createAfterThis({
	afterEach: (hook) => {
		afterEach(hook);
	},
	beforeEach: (hook) => {
		beforeEach(hook);
	},
});
/* eslint-enable jest/no-hooks */
