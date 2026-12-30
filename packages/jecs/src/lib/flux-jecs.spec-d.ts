import { expectTypeOf } from "@flux/test-utils/type-testing";
import type {
	ActionState,
	BindingLike,
	BindingOrigin,
	FluxCore,
	GetBindingsOptions,
	GetPlatformBindingsOptions,
	InputHandle,
	RebindOptions,
	RebindPlatform,
	RegisterAsOptions,
	SimulateActionOptions,
} from "@rbxts/flux";
import { bool, defineActions, defineContexts, direction2d } from "@rbxts/flux";
import type { Entity, Tag } from "@rbxts/jecs";
import { world as createWorld } from "@rbxts/jecs";
import { describe, it } from "@rbxts/jest-globals";

import type { FluxJecsOptions } from "./flux-jecs";
import { FluxJecs } from "./flux-jecs";

const actions = defineActions({
	jump: bool(),
	move: direction2d(),
});

const contexts = defineContexts({
	gameplay: {
		bindings: {
			jump: [Enum.KeyCode.Space],
			move: [Enum.KeyCode.W],
		},
		priority: 0,
	},
	ui: {
		bindings: {
			jump: [Enum.KeyCode.Return],
		},
		priority: 10,
		sink: true,
	},
});

const world = createWorld();
const flux = new FluxJecs(world, { actions, contexts });
const entity = world.entity();

type Flux = typeof flux;
type ActionName = "jump" | "move";
type ContextName = "gameplay" | "ui";
type Core = FluxCore<typeof actions, ContextName>;
type Options = FluxJecsOptions<typeof actions, typeof contexts>;

describe("flux-jecs", () => {
	describe("FluxJecs", () => {
		it("should infer the actions and the contexts from the options", () => {
			expectTypeOf(flux).toEqualTypeOf<FluxJecs<typeof actions, typeof contexts>>();
		});

		describe("ActionState property", () => {
			it("should be typed as Entity<ActionState<T>>", () => {
				expectTypeOf(flux.ActionState).toEqualTypeOf<Entity<ActionState<typeof actions>>>();
			});
		});

		describe("contexts property", () => {
			it("should be a frozen record of Tag per context name", () => {
				expectTypeOf(flux.contexts).toEqualTypeOf<Readonly<Record<ContextName, Tag>>>();
			});

			it("should allow accessing known context tags", () => {
				expectTypeOf(flux.contexts.gameplay).toEqualTypeOf<Tag>();
				expectTypeOf(flux.contexts.ui).toEqualTypeOf<Tag>();
			});
		});

		describe("register", () => {
			it("should take an entity, a parent and one or more known context names", () => {
				expectTypeOf<Parameters<Flux["register"]>>().toEqualTypeOf<
					[options: RegisterAsOptions<ContextName, Entity>]
				>();
			});

			it("should reject no context and an unknown context", () => {
				type Scope = Parameters<Flux["register"]>[0];

				expectTypeOf<{
					contexts: ["gameplay", "ui"];
					handle: Entity;
					parent: Instance;
				}>().toExtend<Scope>();
				expectTypeOf<{
					contexts: [];
					handle: Entity;
					parent: Instance;
				}>().not.toExtend<Scope>();
				expectTypeOf<{
					contexts: ["menu"];
					handle: Entity;
					parent: Instance;
				}>().not.toExtend<Scope>();
			});

			it("should accept the tag that world.entity returns", () => {
				expectTypeOf(entity).toExtend<Parameters<Flux["register"]>[0]["handle"]>();
			});

			it("should return void", () => {
				expectTypeOf<ReturnType<Flux["register"]>>().toEqualTypeOf<void>();
			});
		});

		describe("unregister", () => {
			it("should accept entity and return void", () => {
				expectTypeOf<Flux["unregister"]>().toEqualTypeOf<(entity: Entity) => void>();
			});
		});

		describe("subscribe", () => {
			it("should take an entity, a parent and one or more known context names", () => {
				expectTypeOf<Parameters<Flux["subscribe"]>>().toEqualTypeOf<
					[options: RegisterAsOptions<ContextName, Entity>]
				>();
			});

			it("should return a cancel function", () => {
				expectTypeOf<ReturnType<Flux["subscribe"]>>().toEqualTypeOf<() => void>();
			});
		});

		describe("context methods", () => {
			it("should constrain addContext to known context names and return a cancel", () => {
				expectTypeOf<Flux["addContext"]>().toEqualTypeOf<
					(entity: Entity, context: ContextName) => () => void
				>();
			});

			it("should constrain removeContext to known context names", () => {
				expectTypeOf<Flux["removeContext"]>().toEqualTypeOf<
					(entity: Entity, context: ContextName) => void
				>();
			});

			it("should constrain hasContext to known context names and return boolean", () => {
				expectTypeOf<Flux["hasContext"]>().toEqualTypeOf<
					(entity: Entity, context: ContextName) => boolean
				>();
			});

			it("should return readonly array of context names", () => {
				expectTypeOf(flux.getContexts(entity)).toEqualTypeOf<ReadonlyArray<ContextName>>();
			});
		});

		describe("destroy", () => {
			it("should return void", () => {
				expectTypeOf<Flux["destroy"]>().toEqualTypeOf<() => void>();
			});
		});

		describe("core", () => {
			it("should be typed as FluxCore", () => {
				expectTypeOf(flux.core).toEqualTypeOf<Core>();
			});
		});

		describe("getState", () => {
			it("should return typed ActionState", () => {
				expectTypeOf(flux.getState(entity)).toEqualTypeOf<ActionState<typeof actions>>();
			});
		});

		describe("simulateAction", () => {
			it("should take the value type of the action", () => {
				expectTypeOf<Parameters<typeof flux.simulateAction<"jump">>>().toEqualTypeOf<
					[options: SimulateActionOptions<typeof actions, "jump", Entity>]
				>();
				expectTypeOf<
					Parameters<typeof flux.simulateAction<"move">>[0]["value"]
				>().toEqualTypeOf<Vector2>();
				expectTypeOf<{ action: "jump"; handle: Entity; value: Vector2 }>().not.toExtend<
					Parameters<typeof flux.simulateAction<"jump">>[0]
				>();
			});

			it("should reject invalid action name", () => {
				expectTypeOf<
					Parameters<Flux["simulateAction"]>[0]["action"]
				>().toEqualTypeOf<ActionName>();
			});
		});

		describe("binding reads", () => {
			it("should accept entity for binding reads", () => {
				expectTypeOf<Flux["getBindings"]>().toEqualTypeOf<
					(
						options: GetBindingsOptions<typeof actions, ContextName, Entity>,
					) => ReadonlyArray<BindingLike>
				>();
				expectTypeOf<Flux["getAllBindings"]>().toEqualTypeOf<
					(
						entity: Entity,
						context?: ContextName,
					) => Record<ActionName, ReadonlyArray<BindingLike>>
				>();
				expectTypeOf<Parameters<Flux["getContextInfo"]>>().toEqualTypeOf<
					[entity: Entity, context: ContextName]
				>();
			});

			it("should accept touch, which cannot be written per platform", () => {
				expectTypeOf<Flux["getBindingsForPlatform"]>().toEqualTypeOf<
					(
						options: GetPlatformBindingsOptions<typeof actions, ContextName, Entity>,
					) => ReadonlyArray<BindingLike>
				>();
				expectTypeOf<Flux["getBindingOrigin"]>().toEqualTypeOf<
					(
						options: GetPlatformBindingsOptions<typeof actions, ContextName, Entity>,
					) => BindingOrigin
				>();
			});

			it("should type context info actions by action name", () => {
				expectTypeOf(flux.getContextInfo(entity, "gameplay").actions).toEqualTypeOf<
					ReadonlyArray<ActionName>
				>();
			});

			it("should give one of the three statuses for an entity", () => {
				expectTypeOf<Parameters<Flux["getHandleStatus"]>>().toEqualTypeOf<
					[entity: Entity]
				>();
				expectTypeOf<ReturnType<Flux["getHandleStatus"]>>().toEqualTypeOf<
					"ended" | "registered" | "unknown"
				>();
			});

			it("should type the inert reads like the reads of an entity", () => {
				expectTypeOf(flux.getInertState()).toEqualTypeOf<ActionState<typeof actions>>();
				expectTypeOf<Parameters<Flux["getInertContextInfo"]>>().toEqualTypeOf<
					[context: ContextName]
				>();
				expectTypeOf<ReturnType<Flux["getInertContextInfo"]>>().toEqualTypeOf<
					ReturnType<Flux["getContextInfo"]>
				>();
			});

			it("should narrow the neutral value by action", () => {
				expectTypeOf(flux.getNeutralValue("jump")).toEqualTypeOf<boolean>();
				expectTypeOf(flux.getNeutralValue("move")).toEqualTypeOf<Vector2>();
			});
		});

		describe("rebind", () => {
			it("should accept only bindings that match the action type", () => {
				expectTypeOf<Parameters<typeof flux.rebind<"jump">>>().toEqualTypeOf<
					[options: RebindOptions<typeof actions, "jump", Entity>]
				>();
			});

			it("should reject a Direction2D preset on a Bool action", () => {
				interface Direction2dPreset {
					down: Enum.KeyCode;
					left: Enum.KeyCode;
					right: Enum.KeyCode;
					up: Enum.KeyCode;
				}

				expectTypeOf<{
					action: "jump";
					bindings: Array<Direction2dPreset>;
					handle: Entity;
				}>().not.toExtend<Parameters<typeof flux.rebind<"jump">>[0]>();
				expectTypeOf<{
					action: "move";
					bindings: Array<Direction2dPreset>;
					handle: Entity;
				}>().toExtend<Parameters<typeof flux.rebind<"move">>[0]>();
			});

			it("should reject touch for rebindForPlatform", () => {
				expectTypeOf<
					Parameters<Flux["rebindForPlatform"]>[0]["platform"]
				>().toEqualTypeOf<RebindPlatform>();
				expectTypeOf<"touch">().not.toExtend<
					Parameters<Flux["rebindForPlatform"]>[0]["platform"]
				>();
			});
		});

		describe("update", () => {
			it("should accept deltaTime number", () => {
				expectTypeOf<Flux["update"]>().toEqualTypeOf<(deltaTime: number) => void>();
			});
		});
	});

	describe("FluxJecs coverage of FluxCore", () => {
		type TakesHandle = [InputHandle | { readonly handle: InputHandle }, ...Array<unknown>];
		type HandleMethods = {
			[K in keyof Core]: Parameters<Core[K]> extends TakesHandle ? K : never;
		}[keyof Core];

		it("should find the FluxCore methods that take a handle", () => {
			expectTypeOf<"getState" | "registerAs" | "update">().not.toExtend<HandleMethods>();
			expectTypeOf<"getState" | "registerAs">().toExtend<HandleMethods>();
		});

		it("should forward every FluxCore method that takes a handle", () => {
			type Missing = Exclude<HandleMethods, "registerAs" | "subscribeAs" | keyof Flux>;

			expectTypeOf<Missing>().toBeNever();
		});

		it("should take an Entity where FluxCore takes a handle", () => {
			type Methods = Omit<Flux, "ActionState" | "contexts" | "core">;
			type NotEntity = {
				[K in keyof Methods]: Parameters<Methods[K]> extends TakesHandle ? K : never;
			}[keyof Methods];

			expectTypeOf<NotEntity>().toBeNever();
		});
	});

	describe("FluxJecsOptions", () => {
		it("should reject wrong binding shape for action type", () => {
			const wrongContexts = defineContexts({
				gameplay: {
					bindings: {
						jump: [
							{
								down: Enum.KeyCode.S,
								left: Enum.KeyCode.A,
								right: Enum.KeyCode.D,
								up: Enum.KeyCode.W,
							},
						],
					},
					priority: 0,
				},
			});

			expectTypeOf(wrongContexts).not.toExtend<
				FluxJecsOptions<typeof actions, typeof wrongContexts>["contexts"]
			>();
		});

		it("should accept actionStateComponent option", () => {
			expectTypeOf<Options["actionStateComponent"]>().toEqualTypeOf<
				Entity<ActionState<typeof actions>> | undefined
			>();
		});

		it("should accept debug option", () => {
			expectTypeOf<Options["debug"]>().toEqualTypeOf<boolean | undefined>();
		});

		it("should accept omitted optional fields", () => {
			expectTypeOf<{
				actions: typeof actions;
				contexts: typeof contexts;
			}>().toExtend<Options>();
		});

		it("should reject missing actions", () => {
			expectTypeOf<{ contexts: typeof contexts }>().not.toExtend<Options>();
		});

		it("should reject missing contexts", () => {
			expectTypeOf<{ actions: typeof actions }>().not.toExtend<Options>();
		});
	});
});
