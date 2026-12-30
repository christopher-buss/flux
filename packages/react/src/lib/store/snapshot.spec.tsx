import { render } from "@flux/test-utils/react";
import { describe, expect, it, jest } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { useCachedSnapshot, useVersionedSnapshot } from "./snapshot";

function renderHook<Props extends object, Result>(
	useHook: (props: Props) => Result,
	initial: Props,
) {
	let result: Result;

	function Probe({ hookProps }: { readonly hookProps: Props }): React.ReactNode {
		result = useHook(hookProps);
		return undefined;
	}

	const { rerender } = render(<Probe hookProps={initial} />);

	return {
		getResult: () => result,
		update: (hookProps: Props) => {
			rerender(<Probe hookProps={hookProps} />);
		},
	};
}

function hasSameName(left: { name: string }, right: { name: string }): boolean {
	return left.name === right.name;
}

describe("snapshot", () => {
	describe("useCachedSnapshot", () => {
		it("should return the same object while isEqual holds", () => {
			expect.assertions(2);

			const { getResult } = renderHook(
				() => useCachedSnapshot(() => ({ name: "jump" }), hasSameName),
				{},
			);
			const getSnapshot = getResult();
			const snapshot = getSnapshot();

			expect(snapshot).toStrictEqual({ name: "jump" });
			expect(getSnapshot()).toBe(snapshot);
		});

		it("should return a new object when isEqual reports a change", () => {
			expect.assertions(2);

			let name = "jump";
			const { getResult } = renderHook(
				() => useCachedSnapshot(() => ({ name }), hasSameName),
				{},
			);
			const getSnapshot = getResult();
			getSnapshot();
			name = "move";
			const updated = getSnapshot();

			expect(updated).toStrictEqual({ name: "move" });
			expect(getSnapshot()).toBe(updated);
		});

		it("should keep the reader until read or isEqual changes", () => {
			expect.assertions(3);

			const isNeverEqual = () => false;
			const props = { isEqual: hasSameName, read: () => ({ name: "jump" }) };
			const { getResult, update } = renderHook(
				({
					isEqual,
					read,
				}: {
					isEqual: typeof hasSameName;
					read: () => { name: string };
				}) => {
					return useCachedSnapshot(read, isEqual);
				},
				props,
			);
			const first = getResult();
			const snapshot = first();
			update({ ...props });

			expect(getResult()).toBe(first);

			update({ ...props, read: () => ({ name: "move" }) });

			expect(getResult()()).toStrictEqual({ name: "move" });

			update({ ...props, isEqual: isNeverEqual });

			expect(getResult()()).never.toBe(snapshot);
		});

		it("should keep the object of an earlier reader when the new one is equal to it", () => {
			expect.assertions(1);

			const { getResult, update } = renderHook(
				({ read }: { read: () => { name: string } }) => {
					return useCachedSnapshot(read, hasSameName);
				},
				{ read: () => ({ name: "jump" }) },
			);
			const snapshot = getResult()();
			update({ read: () => ({ name: "jump" }) });

			expect(getResult()()).toBe(snapshot);
		});
	});

	describe("useVersionedSnapshot", () => {
		it("should read one time for each version", () => {
			expect.assertions(3);

			let version = 0;
			const getVersion = () => version;
			const [mock, read] = jest.fn<object, []>(() => ({}));
			const { getResult } = renderHook(() => useVersionedSnapshot(getVersion, read), {});
			const getSnapshot = getResult();
			const first = getSnapshot();

			expect(getSnapshot()).toBe(first);

			version = 1;

			expect(getSnapshot()).never.toBe(first);

			getSnapshot();

			expect(mock).toHaveBeenCalledTimes(2);
		});

		it("should keep undefined as a value of the version", () => {
			expect.assertions(2);

			const [mock, read] = jest.fn<string | undefined, []>(() => {});
			const { getResult } = renderHook(() => useVersionedSnapshot(() => 0, read), {});
			const getSnapshot = getResult();

			expect([getSnapshot(), getSnapshot()]).toStrictEqual([undefined, undefined]);
			expect(mock).toHaveBeenCalledOnce();
		});

		it("should read again when the reader or the version source changes", () => {
			expect.assertions(4);

			const props = { getVersion: () => 0, read: () => "jump" };
			const { getResult, update } = renderHook(
				({ getVersion, read }: { getVersion: () => number; read: () => string }) => {
					return useVersionedSnapshot(getVersion, read);
				},
				props,
			);
			const first = getResult();

			expect(first()).toBe("jump");

			update({ ...props });

			expect(getResult()).toBe(first);

			update({ ...props, read: () => "move" });

			expect(getResult()()).toBe("move");

			update({ ...props, getVersion: () => 1 });

			expect(getResult()).never.toBe(first);
		});
	});
});
