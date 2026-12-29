import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, InputHandle } from "@rbxts/flux";
import { bool, defineActions, defineContexts, direction2d, FluxCore } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";
import type React from "@rbxts/react";

import { FluxReact } from "./flux-react";
import type { FluxCoreSource } from "./flux/source-types";
import type { FluxUseAction } from "./hooks/use-action";
import type { FluxUseBindings } from "./hooks/use-bindings";
import type { FluxUseCapture, FluxUseCaptureAction } from "./hooks/use-capture";
import type { FluxUseFluxHandle } from "./hooks/use-flux-handle";
import type { FluxUseActiveContext, FluxUseInputContext } from "./hooks/use-input-context";

const actions = defineActions({ jump: bool(), move: direction2d() });
const contexts = defineContexts({ gameplay: { bindings: {}, priority: 0 } });

type Actions = typeof actions;
type Provider = FluxReact<Actions, "gameplay">["FluxProvider"];

const core = new FluxCore({ actions, contexts });
const flux = new FluxReact<Actions, keyof typeof contexts>();

describe("FluxReact", () => {
	it("should have callbacks and not methods, so that a caller can destructure them", () => {
		type Wide = FluxReact<Actions, "gameplay" | "menu">;

		const { flush, useActiveContext } = flux;

		expectTypeOf(flush).toEqualTypeOf<() => void>();
		expectTypeOf(useActiveContext).toEqualTypeOf<FluxUseActiveContext<"gameplay">>();
		expectTypeOf(useActiveContext).not.toExtend<Wide["useActiveContext"]>();
	});

	it("should not bleed action types across instances", () => {
		type OtherFlux = FluxReact<Record<"shoot", ActionConfig<"Bool">>, "combat">;

		expectTypeOf<OtherFlux["useAction"]>().not.toEqualTypeOf(flux.useAction);
		expectTypeOf<OtherFlux["useAction"]>().toEqualTypeOf<
			FluxUseAction<Record<"shoot", ActionConfig<"Bool">>>
		>();
	});

	it("should not have the core", () => {
		expectTypeOf<FluxReact<Actions>>().not.toHaveProperty("core");
	});

	it("should type flush as () => void", () => {
		expectTypeOf(flux.flush).toEqualTypeOf<() => void>();
	});

	it("should type FluxProvider as callable with core and handle", () => {
		expectTypeOf(core).toExtend<Parameters<Provider>[0]["core"]>();
		expectTypeOf<Parameters<Provider>[0]>().toExtend<{
			core: FluxCoreSource<Actions, "gameplay">;
			handle: InputHandle;
		}>();
	});

	it("should type FluxProvider return as React.ReactNode", () => {
		expectTypeOf(flux.FluxProvider).returns.toEqualTypeOf<React.ReactNode>();
	});

	it("should type each hook with the actions and contexts", () => {
		expectTypeOf(flux.useAction).toEqualTypeOf<FluxUseAction<Actions>>();
		expectTypeOf(flux.useActiveContext).toEqualTypeOf<FluxUseActiveContext<"gameplay">>();
		expectTypeOf(flux.useBindings).toEqualTypeOf<FluxUseBindings<Actions>>();
		expectTypeOf(flux.useCapture).toEqualTypeOf<FluxUseCapture<Actions>>();
		expectTypeOf(flux.useCaptureAction).toEqualTypeOf<FluxUseCaptureAction>();
		expectTypeOf(flux.useFluxHandle).toEqualTypeOf<FluxUseFluxHandle>();
		expectTypeOf(flux.useInputContext).toEqualTypeOf<
			FluxUseInputContext<Actions, "gameplay">
		>();
	});
});
