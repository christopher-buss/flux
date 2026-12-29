import { render } from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useLayoutEffect, useState } from "@rbxts/react";

import { makeLog } from "#test/helpers/probes";
import { batchSync } from "./batch-sync";

function renderPair() {
	const commits = makeLog<string>();
	let setFirst: (value: string) => void = () => {};

	let setSecond: (value: string) => void = () => {};

	function Pair(): React.ReactNode {
		const [first, updateFirst] = useState("a");
		const [second, updateSecond] = useState("b");
		setFirst = updateFirst;
		setSecond = updateSecond;
		useLayoutEffect(() => {
			commits.push(`${first}${second}`);
		});
		return undefined;
	}

	render(<Pair />);

	return {
		commits,
		setFirst: (value: string) => {
			setFirst(value);
		},
		setSecond: (value: string) => {
			setSecond(value);
		},
	};
}

describe("batchSync", () => {
	it("should commit all updates of the callback one time before it returns", () => {
		expect.assertions(1);

		const { commits, setFirst, setSecond } = renderPair();
		batchSync(() => {
			setFirst("x");
			setSecond("y");
		});

		expect(commits.entries()).toStrictEqual(["ab", "xy"]);
	});

	it("should add the updates of a nested call to the commit of the outer call", () => {
		expect.assertions(1);

		const { commits, setFirst, setSecond } = renderPair();
		batchSync(() => {
			batchSync(() => {
				setFirst("x");
			});
			setSecond("y");
		});

		expect(commits.entries()).toStrictEqual(["ab", "xy"]);
	});

	it("should commit the next call after a callback throws", () => {
		expect.assertions(2);

		const { commits, setFirst } = renderPair();

		expect(() => {
			batchSync(() => {
				assert(false, "broken callback");
			});
		}).toThrow("broken callback");

		batchSync(() => {
			setFirst("x");
		});

		expect(commits.entries()).toStrictEqual(["ab", "xb"]);
	});
});
