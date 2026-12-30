import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, ContextConfig, FluxCore, InputHandle } from "@rbxts/flux";
import type { FluxJecs } from "@rbxts/flux-jecs";
import type { Entity } from "@rbxts/jecs";
import { describe, it } from "@rbxts/jest-globals";

import type { FluxReact } from "../flux-react";
import type { FluxProviderProps } from "./provider";
import type { AnyFluxSource, FluxSource, FluxSourceHandle } from "./source-types";

type Actions = Record<"jump", ActionConfig<"Bool">> & Record<"move", ActionConfig<"Direction2D">>;
type Contexts = "gameplay" | "menu";
type EntitySource = FluxJecs<Actions, Record<Contexts, ContextConfig>>;
type EntityReact = FluxReact<Actions, Contexts, EntitySource>;
type Props = FluxProviderProps<Actions, Contexts, EntitySource>;

describe("source-types", () => {
	describe("FluxSource", () => {
		it("should fit a core and a Jecs wrapper over the same actions", () => {
			expectTypeOf<FluxCore<Actions, Contexts>>().toExtend<
				FluxSource<Actions, Contexts, InputHandle>
			>();
			expectTypeOf<EntitySource>().toExtend<FluxSource<Actions, Contexts, Entity>>();
			expectTypeOf<EntitySource>().toExtend<AnyFluxSource<Actions, Contexts>>();
		});

		it("should reject a source over different actions", () => {
			type OtherSource = FluxJecs<Record<"other", ActionConfig<"Bool">>>;

			expectTypeOf<OtherSource>().not.toExtend<AnyFluxSource<Actions, Contexts>>();
		});
	});

	describe("FluxSourceHandle", () => {
		it("should be the handle of the core or the entity of the wrapper", () => {
			expectTypeOf<
				FluxSourceHandle<FluxCore<Actions, Contexts>>
			>().toEqualTypeOf<InputHandle>();
			expectTypeOf<FluxSourceHandle<EntitySource>>().toEqualTypeOf<Entity>();
		});

		it("should type the provider with the wrapper and an entity", () => {
			expectTypeOf<Props["core"]>().toEqualTypeOf<EntitySource>();
			expectTypeOf<Props["handle"]>().toEqualTypeOf<Entity>();
			expectTypeOf<InputHandle>().not.toExtend<Props["handle"]>();
		});

		it("should type each hook with the wrapper or an entity", () => {
			expectTypeOf<EntityReact["useFluxCore"]>().returns.toEqualTypeOf<EntitySource>();
			expectTypeOf<EntityReact["useFluxHandle"]>().returns.toEqualTypeOf<Entity>();
			expectTypeOf<Parameters<EntityReact["useAction"]>[0]>().toEqualTypeOf<Entity>();
			expectTypeOf<Parameters<EntityReact["useActiveContext"]>[0]>().toEqualTypeOf<Entity>();
			expectTypeOf<Parameters<EntityReact["useBindings"]>[0]["handle"]>().toEqualTypeOf<
				Entity | undefined
			>();
			expectTypeOf<Parameters<EntityReact["useCapture"]>[0]["handle"]>().toEqualTypeOf<
				Entity | undefined
			>();
			expectTypeOf<Parameters<EntityReact["useInputContext"]>[0]>().toEqualTypeOf<Entity>();
		});
	});
});
