/** A value in the log of the scheduler. */
export type YieldedValue = boolean | number | string;

/** The priority of ordinary work. */
export const unstable_NormalPriority: number;

/**
 * Empties the log of the scheduler.
 *
 * @returns The values that {@link unstable_yieldValue} recorded, in order.
 */
export function unstable_clearYields(): Array<YieldedValue>;

/**
 * Runs scheduled work until the log holds `count` values, then stops. An
 * unfinished render stays in progress.
 *
 * @example
 *
 * ```tsx
 * root.render(<App />);
 * unstable_flushNumberOfYields(2);
 *
 * expect(unstable_clearYields()).toStrictEqual(["A", "B"]);
 * ```
 *
 * @param count - The number of values to wait for.
 */
export function unstable_flushNumberOfYields(count: number): void;

/**
 * Queues a callback on the scheduler that React uses.
 *
 * @param priorityLevel - A priority of the scheduler.
 * @param callback - Runs when the scheduler does its work.
 */
export function unstable_scheduleCallback(priorityLevel: number, callback: () => void): void;

/**
 * Records a value in the log of the scheduler, usually from a render.
 *
 * @param value - The value to record.
 */
export function unstable_yieldValue(value: YieldedValue): void;
