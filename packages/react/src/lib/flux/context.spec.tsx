import { render } from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { createContext } from "@rbxts/react";

import { createUseFluxContext } from "./context";

interface TestValue {
	readonly name: string;
}

function createNameContext() {
	const NameContext = createContext<TestValue | undefined>(undefined);
	const useNameContext = createUseFluxContext(NameContext);

	function NameLabel(): React.ReactNode {
		return <textlabel Text={useNameContext().name} />;
	}

	return { NameContext, NameLabel };
}

describe("createUseFluxContext", () => {
	it("should throw the assertion message when used outside a FluxProvider", () => {
		expect.assertions(1);

		const { NameLabel } = createNameContext();

		expect(() => render(<NameLabel />)).toThrow(
			"Flux hooks must be used within a FluxProvider",
		);
	});

	it("should return the value of the nearest provider", () => {
		expect.assertions(1);

		const { NameContext, NameLabel } = createNameContext();

		const { queryByText } = render(
			<NameContext.Provider value={{ name: "outer" }}>
				<NameContext.Provider value={{ name: "inner" }}>
					<NameLabel />
				</NameContext.Provider>
			</NameContext.Provider>,
		);

		expect(queryByText("inner")).toBeDefined();
	});
});
