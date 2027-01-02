import type { ActionMap, ActionState, ContextConfig, Modifier } from "@rbxts/flux";
import type { Entity, World } from "@rbxts/jecs";
import { bulk_remove, ChildOf, world as createWorld, OnRemove, pair } from "@rbxts/jecs";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { FluxJecs } from "./flux-jecs";

const FRAME_TIME = 0.016;

const TEST_ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

const TEST_CONTEXTS = {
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
	},
} satisfies Record<string, ContextConfig>;

type ContextName = keyof typeof TEST_CONTEXTS;
type TestFlux = FluxJecs<typeof TEST_ACTIONS, typeof TEST_CONTEXTS>;

interface TestWorld {
	readonly entity: Entity;
	readonly flux: TestFlux;
	readonly world: World;
}

function createTestWorld(isDebug = true): TestWorld {
	const world = createWorld(isDebug);
	const flux = new FluxJecs(world, { actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
	return { entity: world.entity(), flux, world };
}

function registerEntity(...contexts: ReadonlyArray<"ui">): TestWorld {
	const testWorld = createTestWorld();
	testWorld.flux.register({
		contexts: ["gameplay", ...contexts],
		handle: testWorld.entity,
		parent: new Instance("Folder"),
	});
	return testWorld;
}

function registerWithTags(isDebug: boolean): TestWorld {
	const testWorld = createTestWorld(isDebug);
	const { entity, flux } = testWorld;
	flux.register({ contexts: ["gameplay", "ui"], handle: entity, parent: new Instance("Folder") });
	return testWorld;
}

function listTags({ flux, world }: TestWorld, entity: Entity): Array<ContextName> {
	const names: Array<ContextName> = ["gameplay", "ui"];
	return names.filter((name) => world.has(entity, flux.contexts[name]));
}

function createServerInstances(): Folder {
	const parent = new Instance("Folder");
	const inputFolder = new Instance("Folder");
	inputFolder.Name = "input";
	inputFolder.Parent = parent;
	const gameplay = new Instance("InputContext");
	gameplay.Name = "gameplay";
	gameplay.Parent = inputFolder;
	return parent;
}

describe("fluxJecs", () => {
	it("should register entity, set ActionState component, and add context tag", () => {
		expect.assertions(4);

		const { entity, flux, world } = registerEntity();

		expect(world.has(entity, flux.ActionState)).toBeTrue();
		expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
		expect(flux.getState(entity).pressed("jump")).toBeFalse();

		flux.simulateAction({ action: "jump", handle: entity, value: true });
		flux.update(FRAME_TIME);

		expect(flux.getState(entity).pressed("jump")).toBeTrue();
	});

	it("should add tags for all registered contexts", () => {
		expect.assertions(2);

		const { entity, flux, world } = registerEntity("ui");

		expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
		expect(world.has(entity, flux.contexts.ui)).toBeTrue();
	});

	it("should keep a context tag the entity already carries", () => {
		expect.assertions(1);

		const { entity, flux, world } = createTestWorld();
		world.add(entity, flux.contexts.gameplay);
		flux.register({ contexts: ["gameplay"], handle: entity, parent: new Instance("Folder") });

		expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
	});

	it("should use provided actionStateComponent", () => {
		expect.assertions(1);

		const world = createWorld();
		const customComponent = world.component<never>();
		const flux = new FluxJecs(world, {
			actions: TEST_ACTIONS,
			actionStateComponent: customComponent,
			contexts: TEST_CONTEXTS,
		});

		expect(flux.ActionState).toBe(customComponent);
	});

	it("should throw when registering the same entity twice", () => {
		expect.assertions(1);

		const { entity, flux } = registerEntity();

		expect(() => {
			flux.register({ contexts: ["ui"], handle: entity, parent: new Instance("Folder") });
		}).toThrow("handle already registered");
	});

	it("should freeze the context tags", () => {
		expect.assertions(1);

		const { flux } = createTestWorld();

		expect(table.isfrozen(flux.contexts)).toBeTrue();
	});

	it("should give the replication option to the core", () => {
		expect.assertions(1);

		const world = createWorld();
		const flux = new FluxJecs(world, {
			actions: TEST_ACTIONS,
			contexts: TEST_CONTEXTS,
			replication: { transport: "native" },
		});
		const entity = world.entity();
		flux.subscribe({ contexts: ["gameplay"], handle: entity, parent: createServerInstances() });

		expect(() => {
			flux.addContext(entity, "ui");
		}).toThrow("native replication");
	});

	describe("claims", () => {
		it("should read a claimed action as inert through the ActionState component", () => {
			expect.assertions(2);

			const { entity, flux, world } = registerEntity();
			flux.simulateAction({ action: "jump", handle: entity, value: true });
			flux.update(FRAME_TIME);

			const state = world.get(entity, flux.ActionState);
			assert(state, "the entity has no action state");

			expect(state.pressed("jump")).toBeTrue();

			state.claim("jump");

			expect(state.pressed("jump")).toBeFalse();
		});
	});

	describe("unregister", () => {
		it("should remove ActionState component and context tags from entity", () => {
			expect.assertions(3);

			const { entity, flux, world } = registerEntity("ui");
			flux.unregister(entity);

			expect(world.has(entity, flux.ActionState)).toBeFalse();
			expect(world.has(entity, flux.contexts.gameplay)).toBeFalse();
			expect(world.has(entity, flux.contexts.ui)).toBeFalse();
		});

		it("should make getState throw after unregister", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity();
			flux.unregister(entity);

			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});
	});

	describe("addContext", () => {
		it("should activate context and add jecs tag", () => {
			expect.assertions(2);

			const { entity, flux, world } = registerEntity();
			flux.addContext(entity, "ui");

			expect(flux.hasContext(entity, "ui")).toBeTrue();
			expect(world.has(entity, flux.contexts.ui)).toBeTrue();
		});

		it("should return the cancel function of the core", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity();

			expect(flux.addContext(entity, "ui")).toStrictEqual(expect.any("function"));
		});

		it("should throw on duplicate context", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity();

			expect(() => {
				flux.addContext(entity, "gameplay");
			}).toThrow("context already active");
		});
	});

	describe("removeContext", () => {
		it("should deactivate context and remove jecs tag without affecting others", () => {
			expect.assertions(4);

			const { entity, flux, world } = registerEntity("ui");
			flux.removeContext(entity, "ui");

			expect(flux.hasContext(entity, "ui")).toBeFalse();
			expect(world.has(entity, flux.contexts.ui)).toBeFalse();
			expect(flux.hasContext(entity, "gameplay")).toBeTrue();
			expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
		});

		it("should throw on inactive context", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity();

			expect(() => {
				flux.removeContext(entity, "ui");
			}).toThrow("context not active");
		});
	});

	describe("hasContext", () => {
		it("should return true for active and false for inactive context", () => {
			expect.assertions(2);

			const { entity, flux } = registerEntity();

			expect(flux.hasContext(entity, "gameplay")).toBeTrue();
			expect(flux.hasContext(entity, "ui")).toBeFalse();
		});
	});

	describe("getContexts", () => {
		it("should return all active context names", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity("ui");

			expect(flux.getContexts(entity)).toStrictEqual(
				expect.arrayContaining<ContextName>(["gameplay", "ui"]),
			);
		});
	});

	describe("destroy", () => {
		it("should make all handle operations throw", () => {
			expect.assertions(1);

			const { entity, flux } = registerEntity();
			flux.destroy();

			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});

		it("should clean up multiple registered entities", () => {
			expect.assertions(2);

			const { entity: first, flux, world } = registerEntity();
			const second = world.entity();
			flux.register({ contexts: ["ui"], handle: second, parent: new Instance("Folder") });
			flux.destroy();

			expect(() => {
				flux.getState(first);
			}).toThrow("not registered");
			expect(() => {
				flux.getState(second);
			}).toThrow("not registered");
		});

		it("should remove the component and tags from every entity", () => {
			expect.assertions(4);

			const { entity: first, flux, world } = registerEntity();
			const second = world.entity();
			flux.register({ contexts: ["ui"], handle: second, parent: new Instance("Folder") });
			flux.destroy();

			expect(world.has(first, flux.ActionState)).toBeFalse();
			expect(world.has(first, flux.contexts.gameplay)).toBeFalse();
			expect(world.has(second, flux.ActionState)).toBeFalse();
			expect(world.has(second, flux.contexts.ui)).toBeFalse();
		});

		it("should not change an entity that is no longer registered", () => {
			expect.assertions(1);

			const { entity, flux, world } = registerEntity();
			flux.unregister(entity);
			world.add(entity, flux.contexts.gameplay);
			flux.destroy();

			expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
		});

		it("should forget its entities", () => {
			expect.assertions(1);

			const { entity, flux, world } = registerEntity();
			flux.destroy();
			world.add(entity, flux.contexts.gameplay);
			flux.destroy();

			expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
		});
	});

	describe("deleted entities", () => {
		it("should release the input of a deleted entity", () => {
			expect.assertions(4);

			const { entity, flux, world } = createTestWorld();
			const parent = new Instance("Folder");
			flux.register({ contexts: ["gameplay"], handle: entity, parent });
			const folder = parent.FindFirstChildOfClass("Folder")!;

			expect(folder.GetChildren()).toHaveLength(1);

			world.delete(entity);

			expect(folder.GetChildren()).toBeEmpty();
			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
			expect(() => {
				flux.unregister(entity);
			}).toThrow("not registered");
		});

		it("should leave the server instances of a deleted entity", () => {
			expect.assertions(3);

			const { entity, flux, world } = createTestWorld();
			const parent = createServerInstances();
			const cancel = flux.subscribe({ contexts: ["gameplay"], handle: entity, parent });
			world.delete(entity);

			expect(parent.FindFirstChild("gameplay", true)).toBeDefined();
			expect(cancel).never.toThrow();
			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});

		it("should keep the hook that a given component already has", () => {
			expect.assertions(2);

			const world = createWorld(true);
			const component = world.component<ActionState<typeof TEST_ACTIONS>>();
			const [onRemove, onRemoveFunc] = jest.fn<void, [Entity]>();
			world.set(component, OnRemove, (removed) => {
				onRemoveFunc(removed);
			});
			const flux = new FluxJecs(world, {
				actions: TEST_ACTIONS,
				actionStateComponent: component,
				contexts: TEST_CONTEXTS,
			});
			const entity = world.entity();
			flux.register({
				contexts: ["gameplay"],
				handle: entity,
				parent: new Instance("Folder"),
			});
			world.delete(entity);

			expect(onRemove).toHaveBeenCalledWith(entity);
			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});

		it("should ignore an entity that another instance registered", () => {
			expect.assertions(2);

			const { entity, flux, world } = registerEntity();
			const other = new FluxJecs(world, {
				actions: TEST_ACTIONS,
				actionStateComponent: flux.ActionState,
				contexts: TEST_CONTEXTS,
			});

			expect(() => {
				world.delete(entity);
			}).never.toThrow();
			expect(() => {
				other.getState(entity);
			}).toThrow("not registered");
		});

		it("should release an entity that a hook of another component deletes", () => {
			expect.assertions(1);

			const { entity, flux, world } = registerEntity();
			const vehicle = world.entity();
			const seat = world.component<Entity>();
			world.set(vehicle, seat, entity);
			world.removed(seat, () => {
				world.delete(entity);
			});
			world.delete(vehicle);

			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});

		it("should release a child that the world deletes with its parent", () => {
			expect.assertions(1);

			const { entity, flux, world } = registerEntity();
			const parent = world.entity();
			world.add(entity, pair(ChildOf, parent));
			world.delete(parent);

			expect(() => {
				flux.getState(entity);
			}).toThrow("not registered");
		});

		it("should finish an update in which a modifier deletes an entity", () => {
			expect.assertions(3);

			const world = createWorld(true);
			const doomed = world.entity();
			const pending = new Set([doomed]);
			const deadlyModifier = {
				modify(value: never): never {
					for (const entity of pending) {
						pending.delete(entity);
						world.delete(entity);
					}

					return value;
				},
			} satisfies Modifier;
			const flux = new FluxJecs(world, {
				actions: {
					...TEST_ACTIONS,
					look: { modifiers: [deadlyModifier], type: "Direction2D" },
				},
				contexts: {
					gameplay: {
						bindings: {
							jump: [Enum.KeyCode.Space],
							look: [Enum.KeyCode.Thumbstick2],
							move: [Enum.KeyCode.W],
						},
					},
				},
			});
			const survivor = world.entity();
			for (const entity of [doomed, survivor]) {
				flux.register({
					contexts: ["gameplay"],
					handle: entity,
					parent: new Instance("Folder"),
				});
				flux.simulateAction({ action: "jump", handle: entity, value: true });
			}

			expect(() => {
				flux.update(FRAME_TIME);
			}).never.toThrow();
			expect(flux.getState(survivor).pressed("jump")).toBeTrue();
			expect(() => {
				flux.getState(doomed);
			}).toThrow("not registered");
		});

		it("should release each entity that a system deletes during its query", () => {
			expect.assertions(2);

			const { entity: first, flux, world } = createTestWorld();
			const entities = [first, world.entity(), world.entity()];
			for (const entity of entities) {
				flux.register({ contexts: ["ui"], handle: entity, parent: new Instance("Folder") });
			}

			const deleted = new Array<Entity>();
			for (const [entity] of world.query(flux.ActionState)) {
				deleted.push(entity);
				world.delete(entity);
			}

			expect(deleted).toIncludeSameMembers(entities);
			expect(entities.map((entity) => flux.getHandleStatus(entity))).toStrictEqual([
				"ended",
				"ended",
				"ended",
			]);
		});

		it.each(["register", "subscribe"] as const)(
			"should refuse to %s a deleted entity and change nothing",
			(method) => {
				expect.assertions(3);

				const { entity, flux, world } = createTestWorld();
				const parent = new Instance("Folder");
				world.delete(entity);

				expect(() => {
					flux[method]({ contexts: ["gameplay"], handle: entity, parent });
				}).toThrow("entity is not in the world");
				expect(flux.getHandleStatus(entity)).toBe("ended");
				expect(parent.GetChildren()).toBeEmpty();
			},
		);

		it("should register an entity that has the ID of a deleted one", () => {
			expect.assertions(3);

			const { entity, flux, world } = registerEntity();
			world.delete(entity);
			const recycled = world.entity();
			flux.register({ contexts: ["ui"], handle: recycled, parent: new Instance("Folder") });

			expect(flux.getContexts(recycled)).toStrictEqual(["ui"]);

			world.delete(recycled);
			world.entity(entity);
			flux.register({
				contexts: ["gameplay"],
				handle: entity,
				parent: new Instance("Folder"),
			});

			expect(flux.getContexts(entity)).toStrictEqual(["gameplay"]);
			expect(flux.getHandleStatus(recycled)).toBe("ended");
		});

		it.each<[string, (flux: TestFlux) => Entity]>([
			["ActionState", (flux) => flux.ActionState],
			["a context tag", (flux) => flux.contexts.gameplay],
		])(
			"should release an entity that a hook of %s deletes as it registers",
			(_, getComponent) => {
				expect.assertions(2);

				const { entity, flux, world } = createTestWorld();
				world.added(getComponent(flux), (added) => {
					world.delete(added);
				});

				expect(() => {
					flux.register({
						contexts: ["gameplay", "ui"],
						handle: entity,
						parent: new Instance("Folder"),
					});
				}).never.toThrow();
				expect(flux.getHandleStatus(entity)).toBe("ended");
			},
		);

		it.each(["unregister", "destroy"] as const)(
			"should %s after a later hook of the component hid the delete",
			(method) => {
				expect.assertions(2);

				const { entity, flux, world } = createTestWorld();
				world.set(flux.ActionState, OnRemove, () => {});
				flux.register({
					contexts: ["gameplay"],
					handle: entity,
					parent: new Instance("Folder"),
				});
				world.delete(entity);

				expect(() => {
					flux[method](entity);
				}).never.toThrow();
				expect(flux.getHandleStatus(entity)).toBe("ended");
			},
		);

		it("should stop its listener when it is destroyed", () => {
			expect.assertions(1);

			const { entity, flux, world } = registerEntity();
			flux.destroy();
			flux.register({
				contexts: ["gameplay"],
				handle: entity,
				parent: new Instance("Folder"),
			});
			world.delete(entity);

			expect(flux.getHandleStatus(entity)).toBe("registered");
		});
	});

	describe.each([
		["debug", true],
		["normal", false],
	] as const)("an ActionState that a %s world removes", (_, isDebug) => {
		it("should release the entity at once and its context tags at the next update", () => {
			expect.assertions(4);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.remove(entity, flux.ActionState);

			expect(flux.getHandleStatus(entity)).toBe("ended");
			expect(world.has(entity, flux.ActionState)).toBeFalse();
			expect(listTags(testWorld, entity)).toStrictEqual(["gameplay", "ui"]);

			flux.update(FRAME_TIME);

			expect(listTags(testWorld, entity)).toBeEmpty();
		});

		it("should let bulk_remove take the component, alone or with a tag", () => {
			expect.assertions(4);

			const testWorld = registerWithTags(isDebug);
			const { entity: first, flux, world } = testWorld;
			const second = world.entity();
			flux.register({
				contexts: ["gameplay", "ui"],
				handle: second,
				parent: new Instance("Folder"),
			});
			const health = world.component<number>();
			world.set(first, health, 7);
			bulk_remove(world, first, [flux.ActionState]);
			bulk_remove(world, second, [flux.contexts.ui, flux.ActionState]);
			flux.update(FRAME_TIME);

			expect(flux.getHandleStatus(first)).toBe("ended");
			expect(listTags(testWorld, first)).toBeEmpty();
			expect(listTags(testWorld, second)).toBeEmpty();
			expect(world.get(first, health)).toBe(7);
		});

		it("should release every entity when the component itself is deleted", () => {
			expect.assertions(2);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.delete(flux.ActionState);

			expect(flux.getHandleStatus(entity)).toBe("ended");

			flux.update(FRAME_TIME);

			expect(listTags(testWorld, entity)).toBeEmpty();
		});

		it("should keep only the tags of a registration before the update", () => {
			expect.assertions(3);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.remove(entity, flux.ActionState);
			flux.register({ contexts: ["ui"], handle: entity, parent: new Instance("Folder") });

			expect(listTags(testWorld, entity)).toStrictEqual(["ui"]);

			flux.update(FRAME_TIME);

			expect(listTags(testWorld, entity)).toStrictEqual(["ui"]);
			expect(flux.getHandleStatus(entity)).toBe("registered");
		});

		it("should not change the entity that gets the ID after a delete before the update", () => {
			expect.assertions(2);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.remove(entity, flux.ActionState);
			world.delete(entity);
			const successor = world.entity();
			world.add(successor, flux.contexts.ui);

			expect(() => {
				flux.update(FRAME_TIME);
			}).never.toThrow();
			expect(listTags(testWorld, successor)).toStrictEqual(["ui"]);
		});

		it("should remove the tags when it is destroyed before the update", () => {
			expect.assertions(1);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.remove(entity, flux.ActionState);
			flux.destroy();

			expect(listTags(testWorld, entity)).toBeEmpty();
		});

		it("should release an entity that the world clears", () => {
			expect.assertions(3);

			const testWorld = registerWithTags(isDebug);
			const { entity, flux, world } = testWorld;
			world.clear(entity);

			expect(flux.getHandleStatus(entity)).toBe("ended");
			expect(world.contains(entity)).toBeTrue();
			expect(listTags(testWorld, entity)).toBeEmpty();
		});

		it("should keep only the tags of a registration that a tag listener makes", () => {
			expect.assertions(2);

			const testWorld = registerWithTags(isDebug);
			const { entity: first, flux, world } = testWorld;
			const second = world.entity();
			flux.register({
				contexts: ["gameplay", "ui"],
				handle: second,
				parent: new Instance("Folder"),
			});
			world.remove(first, flux.ActionState);
			world.remove(second, flux.ActionState);
			const waiting = new Set([first, second]);
			const registered = new Array<Entity>();
			world.removed(flux.contexts.gameplay, (removed) => {
				waiting.delete(removed);
				for (const entity of waiting) {
					waiting.delete(entity);
					registered.push(entity);
					flux.register({
						contexts: ["ui"],
						handle: entity,
						parent: new Instance("Folder"),
					});
				}
			});
			flux.update(FRAME_TIME);

			expect(registered).toHaveLength(1);
			expect(registered.map((entity) => listTags(testWorld, entity))).toStrictEqual([["ui"]]);
		});
	});

	describe("getHandleStatus", () => {
		it("should follow an entity from its registration to its delete", () => {
			expect.assertions(5);

			const { entity, flux, world } = createTestWorld();

			expect(flux.getHandleStatus(entity)).toBe("unknown");

			flux.register({
				contexts: ["gameplay"],
				handle: entity,
				parent: new Instance("Folder"),
			});

			expect(flux.getHandleStatus(entity)).toBe("registered");

			flux.unregister(entity);

			expect(flux.getHandleStatus(entity)).toBe("ended");
			expect(flux.getHandleStatus(world.entity())).toBe("unknown");

			world.delete(entity);

			expect(flux.getHandleStatus(entity)).toBe("ended");
		});

		it("should tell a deleted entity from the one that gets its ID", () => {
			expect.assertions(4);

			const { entity, flux, world } = registerEntity();
			world.delete(entity);
			const successor = world.entity();

			expect(flux.getHandleStatus(entity)).toBe("ended");
			expect(flux.getHandleStatus(successor)).toBe("unknown");

			flux.register({ contexts: ["ui"], handle: successor, parent: new Instance("Folder") });
			flux.unregister(successor);

			expect(flux.getHandleStatus(entity)).toBe("ended");
			expect(flux.getHandleStatus(successor)).toBe("ended");
		});

		it("should not know an ID that the world never gave", () => {
			expect.assertions(1);

			const { flux } = registerEntity();
			const other = createWorld();
			for (const _ of $range(1, 50)) {
				other.entity();
			}

			expect(flux.getHandleStatus(other.entity())).toBe("unknown");
		});
	});

	describe("inert reads", () => {
		it("should give the state and the context info of an entity with no input", () => {
			expect.assertions(2);

			const { flux } = createTestWorld();

			expect(flux.getInertState().isEnabled("jump")).toBeFalse();
			expect(flux.getInertContextInfo("ui")).toStrictEqual({
				actions: ["jump"],
				active: false,
				priority: 10,
				sink: false,
			});
		});
	});

	describe("core", () => {
		it("should expose the underlying FluxCore instance", () => {
			expect.assertions(1);

			const { flux } = createTestWorld();

			expect(typeOf(flux.core.update)).toBe("function");
		});
	});

	describe("subscribe", () => {
		it("should set ActionState component, add context tags, and return cancel function", () => {
			expect.assertions(5);

			const { entity, flux, world } = createTestWorld();
			const cancel = flux.subscribe({
				contexts: ["gameplay"],
				handle: entity,
				parent: createServerInstances(),
			});

			expect(world.has(entity, flux.ActionState)).toBeTrue();
			expect(world.has(entity, flux.contexts.gameplay)).toBeTrue();
			expect(cancel).toStrictEqual(expect.any("function"));

			cancel();
			flux.unregister(entity);

			expect(world.has(entity, flux.ActionState)).toBeFalse();
			expect(world.has(entity, flux.contexts.gameplay)).toBeFalse();
		});

		it("should add tags for all subscribed contexts", () => {
			expect.assertions(1);

			const { entity, flux, world } = createTestWorld();
			flux.subscribe({
				contexts: ["gameplay", "ui"],
				handle: entity,
				parent: createServerInstances(),
			});

			expect(world.has(entity, flux.contexts.ui)).toBeTrue();
		});

		it("should throw when subscribing the same entity twice", () => {
			expect.assertions(1);

			const { entity, flux } = createTestWorld();
			const parent = createServerInstances();
			flux.subscribe({ contexts: ["gameplay"], handle: entity, parent });

			expect(() => {
				flux.subscribe({ contexts: ["gameplay"], handle: entity, parent });
			}).toThrow("handle already registered");
		});
	});

	describe("binding reads", () => {
		it("should read context info for the entity", () => {
			expect.assertions(2);

			const { entity, flux } = registerEntity();

			expect(flux.getContextInfo(entity, "gameplay").active).toBeTrue();
			expect(flux.getContextInfo(entity, "ui").priority).toBe(10);
		});

		it("should read default bindings for the entity", () => {
			expect.assertions(4);

			const { entity, flux } = registerEntity();

			expect(flux.getBindings({ action: "jump", handle: entity })).toStrictEqual([
				Enum.KeyCode.Space,
			]);
			expect(
				flux.getBindingsForPlatform({
					action: "jump",
					handle: entity,
					platform: "keyboard",
				}),
			).toStrictEqual([Enum.KeyCode.Space]);
			expect(flux.getAllBindings(entity).move).toStrictEqual([Enum.KeyCode.W]);
			expect(
				flux.getBindingOrigin({ action: "jump", handle: entity, platform: "keyboard" }),
			).toBe("default");
		});

		it("should read the bindings of one context", () => {
			expect.assertions(4);

			const { entity, flux } = registerEntity();

			expect(
				flux.getBindings({ action: "jump", context: "ui", handle: entity }),
			).toStrictEqual([Enum.KeyCode.Return]);
			expect(
				flux.getBindingsForPlatform({
					action: "jump",
					context: "ui",
					handle: entity,
					platform: "keyboard",
				}),
			).toStrictEqual([Enum.KeyCode.Return]);
			expect(flux.getAllBindings(entity, "ui").jump).toStrictEqual([Enum.KeyCode.Return]);
			expect(
				flux.getBindingOrigin({
					action: "move",
					context: "ui",
					handle: entity,
					platform: "keyboard",
				}),
			).toBe("undeclared");
		});

		it("should read the neutral value of an action", () => {
			expect.assertions(2);

			const { flux } = createTestWorld();

			expect(flux.getNeutralValue("jump")).toBeFalse();
			expect(flux.getNeutralValue("move")).toBe(Vector2.zero);
		});
	});

	describe("rebinding", () => {
		it("should rebind and reset an action for the entity", () => {
			expect.assertions(3);

			const { entity, flux } = registerEntity();
			flux.rebind({ action: "jump", bindings: [Enum.KeyCode.J], handle: entity });

			expect(flux.getBindings({ action: "jump", handle: entity })).toStrictEqual([
				Enum.KeyCode.J,
			]);
			expect(
				flux.getBindingOrigin({ action: "jump", handle: entity, platform: "keyboard" }),
			).toBe("override");

			flux.resetBindings(entity, "jump");

			expect(flux.getBindings({ action: "jump", handle: entity })).toStrictEqual([
				Enum.KeyCode.Space,
			]);
		});

		it("should rebind and reset one platform for the entity", () => {
			expect.assertions(4);

			const { entity, flux } = registerEntity();
			flux.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle: entity,
				platform: "gamepad",
			});

			expect(
				flux.getBindingsForPlatform({
					action: "jump",
					handle: entity,
					platform: "gamepad",
				}),
			).toStrictEqual([Enum.KeyCode.ButtonY]);

			flux.resetBindingsForPlatform({ action: "jump", handle: entity, platform: "gamepad" });

			expect(
				flux.getBindingOrigin({ action: "jump", handle: entity, platform: "gamepad" }),
			).toBe("default");

			flux.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle: entity,
				platform: "gamepad",
			});
			flux.resetAllBindingsForPlatform(entity, "gamepad");

			expect(
				flux.getBindingOrigin({ action: "jump", handle: entity, platform: "gamepad" }),
			).toBe("default");
			expect(flux.getBindings({ action: "jump", handle: entity })).toStrictEqual([
				Enum.KeyCode.Space,
			]);
		});

		it("should round-trip bindings through serialize and load", () => {
			expect.assertions(3);

			const { entity: source, flux, world } = registerEntity();
			const target = world.entity();
			flux.register({
				contexts: ["gameplay"],
				handle: target,
				parent: new Instance("Folder"),
			});
			flux.rebind({ action: "jump", bindings: [Enum.KeyCode.J], handle: source });
			flux.loadBindings(target, flux.serializeBindings(source));

			expect(flux.getBindings({ action: "jump", handle: target })).toStrictEqual([
				Enum.KeyCode.J,
			]);

			flux.resetAllBindings(target);

			expect(flux.getBindings({ action: "jump", handle: target })).toStrictEqual([
				Enum.KeyCode.Space,
			]);

			flux.rebindAll(target, flux.serializeBindings(source));

			expect(flux.getBindings({ action: "jump", handle: target })).toStrictEqual([
				Enum.KeyCode.J,
			]);
		});
	});
});
