/**
 * Passes any value to a slot that expects a type, and still suggests the
 * properties of that type.
 *
 * It accepts a value that does not match the type at all, so use it to test an
 * error path with wrong data. Use `fromPartial` for a value that is only
 * incomplete.
 *
 * @example
 *
 * ```ts
 * getUser(fromAny({ body: { id: 124123 } }));
 * ```
 *
 * @template T - The type that the slot expects.
 * @template U - The type of the value.
 * @param mock - The value to pass.
 * @returns The same value, typed as `T`.
 * @see https://github.com/christopher-buss/rbxts-jest-utils/blob/main/src/from-any.ts
 */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- `unknown` in place of U removes the property suggestions of T
export function fromAny<T, U>(mock: NoInfer<T> | U): T {
	return mock as T; // oxlint-disable-line typescript/no-unsafe-type-assertion -- the caller asks for it
}
