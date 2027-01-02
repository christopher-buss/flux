<h1 align="center">Flux</h1>

<div align="center">

[![CI](https://github.com/christopher-buss/flux/actions/workflows/ci.yaml/badge.svg)](https://github.com/christopher-buss/flux/actions/workflows/ci.yaml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

</div>

Flux is a set of packages used to define typed input actions for Roblox and read
them each frame. It is built on the Roblox
[Input Action System](https://create.roblox.com/docs/input/input-action-system).

## Packages

| Package                                | Use                                                               |
| -------------------------------------- | ----------------------------------------------------------------- |
| [`@rbxts/flux`](packages/core/)        | Actions, contexts, triggers, modifiers, rebinds and the core      |
| [`@rbxts/flux-jecs`](packages/jecs/)   | The input of an entity as a component of a Jecs world             |
| [`@rbxts/flux-react`](packages/react/) | Hooks and a provider that read actions and contexts in components |

## Install

```bash
npm install @rbxts/flux
```

The packages need roblox-ts 3 or later. `@rbxts/flux-jecs` and
`@rbxts/flux-react` also need the packages that their README names.

For Luau, you can also install [`@rbxts/flux`](packages/core/) with LPM.

## Quick start

```ts
import {
	bool,
	deadZone,
	defineActions,
	defineContexts,
	direction2d,
	FluxCore,
	hold,
	implicit,
} from "@rbxts/flux";
import { Players, RunService } from "@rbxts/services";

const actions = defineActions({
	heavyAttack: bool({
		triggers: [implicit(hold({ attempting: 0.2, oneShot: true, threshold: 0.5 }))],
	}),
	jump: bool(),
	move: direction2d({ modifiers: [deadZone(0.1)] }),
});

const contexts = defineContexts({
	gameplay: {
		bindings: {
			heavyAttack: [Enum.KeyCode.F, Enum.KeyCode.ButtonR2],
			jump: [Enum.KeyCode.Space, Enum.KeyCode.ButtonA],
			move: [
				Enum.KeyCode.Thumbstick1,
				{
					down: Enum.KeyCode.S,
					left: Enum.KeyCode.A,
					right: Enum.KeyCode.D,
					up: Enum.KeyCode.W,
				},
			],
		},
	},
});

const core = new FluxCore({ actions, contexts });
const handle = core.register({ contexts: ["gameplay"], parent: Players.LocalPlayer });
const input = core.getState(handle);

RunService.PreSimulation.Connect((deltaTime) => {
	core.update(deltaTime);

	if (input.justPressed("jump")) {
		print("jump");
	}

	print(input.direction2d("move"));
});
```

<details>
<summary>Luau</summary>

```luau
local Flux = require(path.to.flux)

local actions = Flux.defineActions({
	heavyAttack = Flux.bool({
		triggers = { Flux.implicit(Flux.hold({ attempting = 0.2, oneShot = true, threshold = 0.5 })) },
	}),
	jump = Flux.bool(),
	move = Flux.direction2d({ modifiers = { Flux.deadZone(0.1) } }),
})

local contexts = Flux.defineContexts({
	gameplay = {
		bindings = {
			heavyAttack = { Enum.KeyCode.F, Enum.KeyCode.ButtonR2 },
			jump = { Enum.KeyCode.Space, Enum.KeyCode.ButtonA },
			move = {
				Enum.KeyCode.Thumbstick1,
				{
					down = Enum.KeyCode.S,
					left = Enum.KeyCode.A,
					right = Enum.KeyCode.D,
					up = Enum.KeyCode.W,
				},
			},
		},
	},
})

local core = Flux.FluxCore.new({ actions = actions, contexts = contexts })
local handle = core:register({ contexts = { "gameplay" }, parent = Players.LocalPlayer })
local input = core:getState(handle)

RunService.PreSimulation:Connect(function(deltaTime)
	core:update(deltaTime)

	if input:justPressed("jump") then
		print("jump")
	end

	print(input:direction2d("move"))
end)
```

</details>

## Read more

- The README of each package, in the table above.
- The [glossary](GLOSSARY.md) holds the terms.
- The [decisions](docs/adr) hold the reasons for the rules.

## Contribute

[Open an issue](https://github.com/christopher-buss/flux/issues) for a problem
or an idea. See [CONTRIBUTING.md](CONTRIBUTING.md) to work on the code.

The `christopher-buss/flux` repository is a mirror: its commits come from
another repository.

## License

[MIT](LICENSE)
