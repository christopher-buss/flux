export { expectTypeOf, type ExpectTypeOf } from "expect-type";

/**
 * Checks at compile time that a value is assignable to a type.
 *
 * Use `expectTypeOf` when the test needs more than assignability.
 *
 * @example
 *
 * ```ts
 * assertType<string>(getName());
 * ```
 *
 * @template T - The type that the value must be assignable to.
 * @param value - The value to check.
 * @see https://github.com/christopher-buss/rbxts-jest-utils/blob/main/src/type-testing/assert-type.ts
 */
// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- the caller gives T to check the value
export function assertType<T>(value: T): void;
