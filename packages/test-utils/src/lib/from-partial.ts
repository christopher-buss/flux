/**
 * `T` with each property optional, at every depth of its objects.
 *
 * @template T - The type to make partial.
 */
type DeepPartial<T> = T extends
	| Callback
	| ReadonlyArray<unknown>
	| ReadonlyMap<unknown, unknown>
	| ReadonlySet<unknown>
	? T
	: T extends object
		? { [Key in keyof T]?: DeepPartial<T[Key]> }
		: T;

/**
 * Passes a deep partial to a slot that expects the full type.
 *
 * Use it when the test needs only some of the properties. A property that is
 * there must have its correct type, and an array, a map or a set must be
 * complete.
 *
 * @example
 *
 * ```ts
 * getUser(fromPartial({ body: { id: "123" } }));
 * ```
 *
 * @template T - The type that the slot expects.
 * @param mock - The properties that the test needs.
 * @returns The same value, typed as `T`.
 * @see https://github.com/christopher-buss/rbxts-jest-utils/blob/main/src/from-partial.ts
 */
export function fromPartial<T>(mock: NoInfer<DeepPartial<T>>): T {
	return mock as T; // oxlint-disable-line typescript/no-unsafe-type-assertion -- the caller asks for it
}
