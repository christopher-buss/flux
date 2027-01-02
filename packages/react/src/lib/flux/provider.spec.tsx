import { fromAny } from "@flux/test-utils";
import { render } from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { FluxCore } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { createContext, useContext } from "@rbxts/react";

import type { TestActions, TestContexts } from "#test/helpers/input";
import { TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { makeLog } from "#test/helpers/probes";
import { createFluxProvider } from "./provider";
import type { FluxContextValue } from "./source-types";

type TestContextValue = FluxContextValue<
	TestActions,
	TestContexts,
	InputHandle,
	FluxCore<TestActions, TestContexts>
>;

const FIRST_HANDLE = fromAny<InputHandle, number>(1);
const SECOND_HANDLE = fromAny<InputHandle, number>(2);

function createTestProvider() {
	const TestContext = createContext<TestContextValue | undefined>(undefined);
	const signal = { getVersion: () => 3, subscribe: () => () => {} };
	const values = makeLog<TestContextValue>();

	function ValueProbe(): React.ReactNode {
		const value = useContext(TestContext);
		assert(value !== undefined, "the probe needs a provider");
		values.push(value);
		return <textlabel Text={`handle:${value.handle}`} />;
	}

	return {
		createTestCore: () => new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS }),
		FluxProvider: createFluxProvider(TestContext, signal),
		signal,
		ValueProbe,
		values: values.entries,
	};
}

describe("createFluxProvider", () => {
	it("should give its core, its handle and the update signal to its children", () => {
		expect.assertions(1);

		const { createTestCore, FluxProvider, signal, ValueProbe, values } = createTestProvider();
		const core = createTestCore();

		render(
			<FluxProvider core={core} handle={FIRST_HANDLE}>
				<ValueProbe />
			</FluxProvider>,
		);

		expect(values()).toStrictEqual([{ ...signal, core, handle: FIRST_HANDLE }]);
	});

	it("should keep the value until the core or the handle changes", () => {
		expect.assertions(3);

		const { createTestCore, FluxProvider, ValueProbe, values } = createTestProvider();
		const firstCore = createTestCore();
		const secondCore = createTestCore();

		const { rerender } = render(
			<FluxProvider core={firstCore} handle={FIRST_HANDLE}>
				<ValueProbe />
			</FluxProvider>,
		);
		rerender(
			<FluxProvider core={firstCore} handle={FIRST_HANDLE}>
				<ValueProbe />
			</FluxProvider>,
		);

		expect(values()[1]).toBe(values()[0]);

		rerender(
			<FluxProvider core={firstCore} handle={SECOND_HANDLE}>
				<ValueProbe />
			</FluxProvider>,
		);

		expect(values().map((value) => value.handle)).toStrictEqual([
			FIRST_HANDLE,
			FIRST_HANDLE,
			SECOND_HANDLE,
		]);

		rerender(
			<FluxProvider core={secondCore} handle={SECOND_HANDLE}>
				<ValueProbe />
			</FluxProvider>,
		);

		expect(values().map((value) => value.core === secondCore)).toStrictEqual([
			false,
			false,
			false,
			true,
		]);
	});

	it("should let an inner provider override the outer default handle", () => {
		expect.assertions(2);

		const { createTestCore, FluxProvider, ValueProbe } = createTestProvider();
		const core = createTestCore();

		const { queryByText } = render(
			<FluxProvider core={core} handle={FIRST_HANDLE}>
				<ValueProbe />
				<FluxProvider core={core} handle={SECOND_HANDLE}>
					<ValueProbe />
				</FluxProvider>
			</FluxProvider>,
		);

		expect(queryByText("handle:1")).toBeDefined();
		expect(queryByText("handle:2")).toBeDefined();
	});
});
