/**
 * Yields the current thread until the events and threads that are already
 * deferred have run.
 *
 * @example
 *
 * ```ts
 * bindable.Fire("hit");
 * awaitDefer();
 *
 * expect(received).toBe("hit");
 * ```
 */
export function awaitDefer(): void {
	task.defer(coroutine.running());
	coroutine.yield();
}
