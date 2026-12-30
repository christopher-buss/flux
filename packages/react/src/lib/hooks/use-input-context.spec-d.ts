import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, AllActions, InputHandle } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";

import type {
	FluxInputContextInfo,
	FluxUseActiveContext,
	FluxUseInputContext,
} from "./use-input-context";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type Contexts = "gameplay" | "ui";
type ContextArguments = [context: Contexts] | [handle: InputHandle, context: Contexts];

describe("use-input-context", () => {
	describe("FluxInputContextInfo", () => {
		it("should hold the config and the active state", () => {
			expectTypeOf<FluxInputContextInfo<Actions>>().toEqualTypeOf<{
				readonly actions: ReadonlyArray<AllActions<Actions>>;
				readonly isActive: boolean;
				readonly priority: number;
				readonly sink: boolean;
			}>();
		});
	});

	describe("FluxUseActiveContext", () => {
		it("should take a known context, with or without a handle", () => {
			expectTypeOf<
				FluxUseActiveContext<Contexts>
			>().parameters.toEqualTypeOf<ContextArguments>();
		});

		it("should return a boolean", () => {
			expectTypeOf<FluxUseActiveContext<Contexts>>().returns.toEqualTypeOf<boolean>();
		});
	});

	describe("FluxUseInputContext", () => {
		it("should take a known context, with or without a handle", () => {
			expectTypeOf<
				FluxUseInputContext<Actions, Contexts>
			>().parameters.toEqualTypeOf<ContextArguments>();
		});

		it("should return the info of the context", () => {
			expectTypeOf<FluxUseInputContext<Actions, Contexts>>().returns.toEqualTypeOf<
				FluxInputContextInfo<Actions>
			>();
		});
	});
});
