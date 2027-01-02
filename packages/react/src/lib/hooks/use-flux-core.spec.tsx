import { render } from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useEffect } from "@rbxts/react";

import { createTestFlux } from "#test/helpers/unit/flux";
import { createUseFluxCore } from "./use-flux-core";

describe("useFluxCore", () => {
	it("should return the core supplied to the FluxProvider", () => {
		expect.assertions(1);

		const { core, FluxProvider, useFluxContext } = createTestFlux();
		const useFluxCore = createUseFluxCore(useFluxContext);

		function Probe(): React.ReactNode {
			return <textlabel Text={`same:${useFluxCore() === core}`} />;
		}

		const { queryByText } = render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText("same:true")).toBeDefined();
	});

	it("should let components imperatively call addContext via the returned core", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, useFluxContext } = createTestFlux();
		const useFluxCore = createUseFluxCore(useFluxContext);

		function Probe(): React.ReactNode {
			const fluxCore = useFluxCore();
			useEffect(() => {
				fluxCore.addContext(handle, "menu");
			}, [fluxCore]);
			return undefined;
		}

		expect(core.hasContext(handle, "menu")).toBeFalse();

		render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(core.hasContext(handle, "menu")).toBeTrue();
	});
});
