import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, InputHandle } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";

import type { FluxCoreSource } from "../flux/source-types";
import type { FluxUseFluxCore } from "./use-flux-core";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type Contexts = "gameplay" | "menu";
type UseFluxCore = FluxUseFluxCore<Actions, Contexts>;

describe("FluxUseFluxCore", () => {
	it("should return the members of a core with the actions and contexts", () => {
		expectTypeOf<ReturnType<UseFluxCore>>().toEqualTypeOf<FluxCoreSource<Actions, Contexts>>();
	});

	it("should reject unknown context names on addContext", () => {
		expectTypeOf<ReturnType<UseFluxCore>["addContext"]>().parameters.toEqualTypeOf<
			[handle: InputHandle, context: Contexts]
		>();
	});
});
