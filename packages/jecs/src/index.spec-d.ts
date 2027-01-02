import { expectTypeOf } from "@flux/test-utils/type-testing";
import type { ActionConfig, ActionState, ContextConfig, FluxCoreOptions } from "@rbxts/flux";
import type { Entity, Tag, World } from "@rbxts/jecs";
import { describe, it } from "@rbxts/jest-globals";

import type * as Entry from "./index";

type Actions = Record<"jump", ActionConfig<"Bool">>;
type Contexts = Record<"gameplay", ContextConfig>;

describe("flux-jecs entry types", () => {
	it("should export only the class at run time", () => {
		expectTypeOf<keyof typeof Entry>().toEqualTypeOf<"FluxJecs">();
	});

	it("should make a FluxJecs from a world and options", () => {
		expectTypeOf<
			ConstructorParameters<typeof Entry.FluxJecs<Actions, Contexts>>
		>().toEqualTypeOf<[world: World, options: Entry.FluxJecsOptions<Actions, Contexts>]>();
	});

	it("should accept every option of FluxCore", () => {
		expectTypeOf<Entry.FluxJecsOptions<Actions, Contexts>>().toExtend<
			FluxCoreOptions<Actions, Contexts>
		>();
	});

	it("should give the component and the tags their Jecs types", () => {
		expectTypeOf<Entry.FluxJecs<Actions, Contexts>["ActionState"]>().toEqualTypeOf<
			Entity<ActionState<Actions>>
		>();
		expectTypeOf<
			Entry.FluxJecs<Actions, Contexts>["contexts"]["gameplay"]
		>().toEqualTypeOf<Tag>();
	});
});
