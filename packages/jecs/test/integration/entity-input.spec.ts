import { bool, defineActions, defineContexts, direction2d } from "@rbxts/flux";
import type { Entity } from "@rbxts/jecs";
import { world as createWorld } from "@rbxts/jecs";
import { describe, expect, it } from "@rbxts/jest-globals";

import { FluxJecs } from "#src/index";

const FRAME_TIME = 0.016;

const actions = defineActions({ jump: bool(), move: direction2d() });
const contexts = defineContexts({
	gameplay: {
		bindings: { jump: [Enum.KeyCode.Space], move: [Enum.KeyCode.Thumbstick1] },
	},
	menu: {
		bindings: { jump: [Enum.KeyCode.Return] },
		priority: 2000,
		sink: true,
	},
});

function createInputWorld() {
	const world = createWorld();
	const flux = new FluxJecs(world, { actions, contexts });

	function findJumping(): Array<Entity> {
		const jumping = new Array<Entity>();
		for (const [entity, input] of world.query(flux.ActionState, flux.contexts.gameplay)) {
			if (input.justPressed("jump")) {
				jumping.push(entity);
			}
		}

		return jumping;
	}

	return { findJumping, flux, world };
}

describe("entity-input", () => {
	describe("entity input", () => {
		it("should give a system the input of each registered entity", () => {
			expect.assertions(4);

			const { findJumping, flux, world } = createInputWorld();
			const player = world.entity();
			const idle = world.entity();
			flux.register({
				contexts: ["gameplay"],
				handle: player,
				parent: new Instance("Folder"),
			});
			flux.register({ contexts: ["gameplay"], handle: idle, parent: new Instance("Folder") });

			expect(findJumping()).toBeEmpty();

			flux.simulateAction({ action: "jump", handle: player, value: true });
			flux.simulateAction({ action: "move", handle: player, value: new Vector2(1, 0) });
			flux.update(FRAME_TIME);

			expect(findJumping()).toStrictEqual([player]);
			expect(flux.getState(player).direction2d("move")).toStrictEqual(new Vector2(1, 0));

			flux.unregister(player);

			expect(findJumping()).toBeEmpty();
		});

		it("should follow the contexts of an entity with its tags", () => {
			expect.assertions(4);

			const { flux, world } = createInputWorld();
			const player = world.entity();
			flux.register({
				contexts: ["gameplay"],
				handle: player,
				parent: new Instance("Folder"),
			});
			flux.addContext(player, "menu");
			flux.simulateAction({ action: "move", handle: player, value: new Vector2(1, 0) });
			flux.update(FRAME_TIME);

			expect(world.has(player, flux.contexts.menu)).toBeTrue();
			expect(flux.getState(player).direction2d("move")).toBe(Vector2.zero);

			flux.removeContext(player, "menu");
			flux.simulateAction({ action: "move", handle: player, value: new Vector2(1, 0) });
			flux.update(FRAME_TIME);

			expect(world.has(player, flux.contexts.menu)).toBeFalse();
			expect(flux.getState(player).direction2d("move")).toStrictEqual(new Vector2(1, 0));
		});
	});

	describe("entities that share a parent", () => {
		function createPair() {
			const parent = new Instance("Folder");
			const { flux, world } = createInputWorld();
			return { first: world.entity(), flux, parent, second: world.entity(), world };
		}

		it("should keep the menu of one entity when the other one unregisters", () => {
			expect.assertions(3);

			const { first, flux, parent, second, world } = createPair();
			for (const entity of [first, second]) {
				flux.register({ contexts: ["gameplay"], handle: entity, parent });
				flux.addContext(entity, "menu");
			}

			flux.unregister(first);
			const instances = parent.FindFirstChild("input")!.GetChildren();

			expect(instances.map(({ Name }) => Name)).toIncludeSameMembers(["gameplay", "menu"]);
			expect(world.has(first, flux.contexts.menu)).toBeFalse();
			expect(world.has(second, flux.contexts.menu)).toBeTrue();
		});

		it("should refuse a second subscribed entity until the first one unregisters", () => {
			expect.assertions(4);

			const { first, flux, parent, second, world } = createPair();
			flux.subscribe({ contexts: ["gameplay"], handle: first, parent });

			expect(() => {
				flux.subscribe({ contexts: ["gameplay"], handle: second, parent });
			}).toThrow(`handle ${first} already subscribes to`);
			expect(world.has(first, flux.ActionState)).toBeTrue();
			expect(world.has(second, flux.ActionState)).toBeFalse();

			flux.unregister(first);
			flux.subscribe({ contexts: ["gameplay"], handle: second, parent });

			expect(world.has(second, flux.ActionState)).toBeTrue();
		});

		it("should subscribe the new entity of a player after a respawn", () => {
			expect.assertions(2);

			const { first, flux, parent, second, world } = createPair();
			flux.subscribe({ contexts: ["gameplay"], handle: first, parent });
			world.delete(first);
			flux.subscribe({ contexts: ["gameplay"], handle: second, parent });
			flux.simulateAction({ action: "jump", handle: second, value: true });
			flux.update(FRAME_TIME);

			expect(flux.getState(second).pressed("jump")).toBeTrue();
			expect(() => {
				flux.getState(first);
			}).toThrow("not registered");
		});
	});
});
