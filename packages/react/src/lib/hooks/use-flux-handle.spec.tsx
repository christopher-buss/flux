import { render } from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { createTestFlux } from "#test/helpers/unit/flux";
import { createUseFluxHandle } from "./use-flux-handle";

describe("useFluxHandle", () => {
	it("should return the handle supplied to the FluxProvider", () => {
		expect.assertions(1);

		const { FluxProvider, handle, useFluxContext } = createTestFlux();
		const useFluxHandle = createUseFluxHandle(useFluxContext);

		function Probe(): React.ReactNode {
			return <textlabel Text={`same:${useFluxHandle() === handle}`} />;
		}

		const { queryByText } = render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText("same:true")).toBeDefined();
	});
});
