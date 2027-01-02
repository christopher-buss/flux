/**
 * Checks whether two values are the same value, as `Object.is` does.
 *
 * @remarks
 * This is `===` with two exceptions: `NaN` is the same as `NaN`, and `0` is not
 * the same as `-0`. A datatype that holds `NaN`, such as a `Vector3`, is the same
 * as each other value that is not equal to itself. Unlike in JavaScript, `===`
 * compares Roblox datatypes by value and calls the `__eq` metamethod.
 *
 * @param left - The first value.
 * @param right - The second value.
 * @returns Whether the values are the same.
 * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/is
 * @see https://github.com/Roblox/luau-polyfill/blob/eb40fc95132f08555e5ce4539a8e2bd2f24678b9/modules/collections/src/Object/is.lua
 */
// eslint-disable-next-line flawless/no-unknown-parameters -- `Object.is` compares values of every type.
export function objectIs(left: unknown, right: unknown): boolean {
	if (left === 0 && right === 0) {
		return 1 / left === 1 / right;
	}

	// oxlint-disable-next-line no-self-compare -- only NaN, or a datatype that holds it, differs from itself.
	return left === right || (left !== left && right !== right);
}
