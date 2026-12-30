# @rbxts/flux-jecs

`@rbxts/flux-jecs` is a package used to connect [flux](../core/README.md) to the
entities of a [Jecs](https://github.com/Ukendio/jecs) world. Your systems then
query the input of a player in the same way as any other component.

- An entity ID is the handle of an input consumer, so you keep no map between
  the two.
- The action state of an entity is a component.
- Each context is a tag, which an entity has while the context is active.
- All methods of a flux core that take a handle take an entity here: contexts,
  rebinds, saves and binding reads.

## Install

```bash
npm install @rbxts/flux-jecs @rbxts/flux @rbxts/jecs
```

## Connect a world

Define actions and contexts [with flux](../core/README.md#define-actions). Make
a `FluxJecs` with them and your world, and register each entity that reads
input. Update flux one time each frame, before the systems that read input.

```ts
import { bool, defineActions, defineContexts, direction2d } from "@rbxts/flux";
import { FluxJecs } from "@rbxts/flux-jecs";
import { world as createWorld } from "@rbxts/jecs";
import { Players, RunService } from "@rbxts/services";

const actions = defineActions({ jump: bool(), move: direction2d() });
const contexts = defineContexts({
	gameplay: {
		bindings: {
			jump: [Enum.KeyCode.Space, Enum.KeyCode.ButtonA],
			move: [Enum.KeyCode.Thumbstick1],
		},
	},
	menu: {
		bindings: { jump: [Enum.KeyCode.Return] },
		priority: 2000,
		sink: true,
	},
});

const world = createWorld();
const flux = new FluxJecs(world, { actions, contexts });

const player = world.entity();
flux.register({ contexts: ["gameplay"], handle: player, parent: Players.LocalPlayer });

RunService.PreSimulation.Connect((deltaTime) => {
	flux.update(deltaTime);

	for (const [entity, input] of world.query(flux.ActionState, flux.contexts.gameplay)) {
		if (input.justPressed("jump")) {
			print(`${entity} jumps`);
		}
	}
});
```

- Make one instance for the whole game and share it. A second instance has its
  own component, tags and input.
- The component holds the same object for as long as the entity is registered.
  Its reads change each frame, but Jecs does not see a change, so do not wait
  for one with `world.changed`.
- To use a component that you already have, give it as `actionStateComponent`.

## Change contexts

```ts
flux.addContext(player, "menu");
flux.removeContext(player, "menu");
```

These methods also add and remove the tag. Do not add or remove the tag
yourself: flux does not see that change. For the same reason, do not call
methods on `flux.core` that register an entity or change its contexts.

## Remove an entity

Delete the entity, or call `unregister` to keep the entity and stop its input:

```ts
flux.unregister(player);
```

- Both destroy the input instances that flux made, and free the parent for the
  `subscribe` of a new entity, such as after a respawn.
- An entity is registered only while it has the `flux.ActionState` component. If
  you remove the component yourself, flux unregisters the entity at once. The
  next `update` removes its context tags, so a query must read the component and
  not only a tag.
- A method that needs a registered entity throws after the delete, `unregister`
  too. `getHandleStatus` tells you if the entity is registered.

`destroy` unregisters every entity, and leaves the entities in the world.

## License

[MIT](https://github.com/christopher-buss/flux/blob/main/LICENSE)
