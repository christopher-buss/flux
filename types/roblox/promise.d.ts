/**
 * Types `Promise` rejection callbacks with `unknown` instead of `any`.
 *
 * @template T - The fulfilled value type.
 */
interface Promise<T> {
	/**
	 * Attaches fulfillment and rejection callbacks.
	 *
	 * @template TResult1 - The fulfillment callback result type.
	 * @template TResult2 - The rejection callback result type.
	 * @param onResolved - Called with the fulfilled value.
	 * @param onRejected - Called with the rejection value, which can be any Luau value.
	 * @returns A promise for the callback result.
	 */
	andThen<TResult1 = T, TResult2 = never>(
		this: Promise<T>,
		onResolved?: ((value: T) => Promise<TResult1> | TResult1) | void,
		onRejected?: ((reason: unknown) => Promise<TResult2> | TResult2) | void,
	): Promise<TResult1 | TResult2>;
	/**
	 * Attaches a rejection callback.
	 *
	 * @template TResult - The rejection callback result type.
	 * @param onRejected - Called with the rejection value, which can be any Luau value.
	 * @returns A promise for the fulfilled value or the callback result.
	 */
	catch<TResult = never>(
		this: Promise<T>,
		onRejected?: ((reason: unknown) => Promise<TResult> | TResult) | void,
	): Promise<T | TResult>;
	/**
	 * Attaches fulfillment and rejection callbacks.
	 *
	 * @template TResult1 - The fulfillment callback result type.
	 * @template TResult2 - The rejection callback result type.
	 * @param onResolved - Called with the fulfilled value.
	 * @param onRejected - Called with the rejection value, which can be any Luau value.
	 * @returns A promise for the callback result.
	 */
	then<TResult1 = T, TResult2 = never>(
		this: Promise<T>,
		onResolved?: ((value: T) => Promise<TResult1> | TResult1) | void,
		onRejected?: ((reason: unknown) => Promise<TResult2> | TResult2) | void,
	): Promise<TResult1 | TResult2>;
}

/**
 * Types `PromiseLike` rejection callbacks with `unknown` instead of `any`.
 *
 * @template T - The fulfilled value type.
 */
interface PromiseLike<T> {
	/**
	 * Attaches fulfillment and rejection callbacks.
	 *
	 * @template TResult1 - The fulfillment callback result type.
	 * @template TResult2 - The rejection callback result type.
	 * @param onResolved - Called with the fulfilled value.
	 * @param onRejected - Called with the rejection value, which can be any Luau value.
	 * @returns A promise for the callback result.
	 */
	then<TResult1 = T, TResult2 = never>(
		this: Promise<T>,
		onResolved?: ((value: T) => Promise<TResult1> | TResult1) | void,
		onRejected?: ((reason: unknown) => Promise<TResult2> | TResult2) | void,
	): Promise<TResult1 | TResult2>;
}
