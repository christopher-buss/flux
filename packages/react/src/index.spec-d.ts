import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, FluxCore, InputHandle, InputPlatform } from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";
import type React from "@rbxts/react";

import type * as Entry from "./index";
import type {
	CaptureTokenLike,
	FluxCoreSource,
	FluxProviderProps,
	FluxSource,
	FluxSourceHandle,
	FluxUseBindings,
	FluxUseCapture,
	FluxUseCaptureAction,
	UseBindingsOptions,
	UseCaptureOptions,
	UseHandleCaptureOptions,
} from "./index";
import { FluxReact } from "./index";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type Contexts = "gameplay" | "menu";
type Entity = number & { readonly entity: true };
type EntitySource = FluxSource<Actions, Contexts, Entity>;

const flux = new FluxReact<Actions, Contexts>();
const entityFlux = new FluxReact<Actions, Contexts, EntitySource>();

describe("flux-react entry types", () => {
	it("should export the class and the platform hook", () => {
		expectTypeOf<"FluxReact" | "useInputPlatform">().toExtend<keyof typeof Entry>();
		expectTypeOf<typeof Entry.useInputPlatform>().toEqualTypeOf<() => InputPlatform>();
	});

	it("should know the actions and contexts of the type arguments", () => {
		expectTypeOf(flux.useFluxCore).returns.toEqualTypeOf<FluxCoreSource<Actions, Contexts>>();
	});

	it("should capture the actions and show their bindings", () => {
		expectTypeOf(flux.useBindings).toEqualTypeOf<FluxUseBindings<Actions>>();
		expectTypeOf(flux.useCapture).toEqualTypeOf<FluxUseCapture<Actions>>();
		expectTypeOf(flux.useCaptureAction).toEqualTypeOf<FluxUseCaptureAction>();
		expectTypeOf<Parameters<FluxUseCaptureAction>[0]>().toEqualTypeOf<CaptureTokenLike>();
		expectTypeOf<UseCaptureOptions>().toHaveProperty("debugLabel");
	});

	it("should take the action in an object after a handle", () => {
		expectTypeOf<Parameters<typeof flux.useBindings>[1]>().toEqualTypeOf<
			UseBindingsOptions<Actions>
		>();
		expectTypeOf<Parameters<typeof flux.useCapture>[1]>().toEqualTypeOf<
			UseHandleCaptureOptions<Actions, "jump" | "move">
		>();
	});

	it("should take a core and its handle in the provider", () => {
		expectTypeOf(flux.FluxProvider).parameters.toEqualTypeOf<
			[FluxProviderProps<Actions, Contexts>]
		>();
		expectTypeOf(flux.FluxProvider).returns.toEqualTypeOf<React.ReactNode>();
	});

	it("should use the handle type of another source in each hook", () => {
		expectTypeOf<FluxSourceHandle<EntitySource>>().toEqualTypeOf<Entity>();
		expectTypeOf<FluxSourceHandle<FluxCore<Actions, Contexts>>>().toEqualTypeOf<InputHandle>();
		expectTypeOf(entityFlux.FluxProvider).parameter(0).toHaveProperty("handle");
		expectTypeOf(entityFlux.useFluxHandle).returns.toEqualTypeOf<Entity>();
		expectTypeOf(entityFlux.useFluxCore).returns.toEqualTypeOf<EntitySource>();
		expectTypeOf(entityFlux.useActiveContext).parameters.toEqualTypeOf<
			[context: Contexts] | [handle: Entity, context: Contexts]
		>();
	});
});
