# @rbxts/flux

`@rbxts/flux` is a package used to define typed input actions and read them each
frame, on top of the Roblox
[Input Action System](https://create.roblox.com/docs/input/input-action-system).
The terms are in the [Flux glossary](../../GLOSSARY.md).

- Actions with a typed value: a boolean, a number, a vector or a screen
  position.
- Contexts that bind keys, buttons and sticks to actions, with a priority and a
  sink.
- Modifiers that change the value of an action.
- Triggers that decide when an action fires, such as a hold or a double tap.
- A core that makes the input instances, updates them and gives the action state
  of each consumer.
- Rebinds for each platform, with a reset, a save and a load.
- The input platform that the player uses now, with a change signal and an
  override.
- Action state with presses, releases, values and durations.
- Claims and captures that take an action away from the other readers.

## Install

```bash
npm install @rbxts/flux
```

### Install with LPM

To use the package from Luau, install it with LPM, the package manager in
[Lute](https://github.com/luau-lang/lute). You need a Lute nightly of 2026-11-17
or later, or the first stable version after it.

1. Add the package to your `pkg.luau`:

   ```luau
   return {
   	package = {
   		dependencies = {
   			flux = {
   				sourceKind = "github",
   				source = "https://github.com/christopher-buss/flux",
   				rev = "luau-v<version>",
   			},
   		},
   	},
   }
   ```

2. Run `lute pkg install --vendor`.
3. In your Rojo project, add `"flux": { "$path": ".lpm/flux@luau-v<version>" }`
   to `ReplicatedStorage.Packages`, with the same version.

The rest of this README uses TypeScript. In Luau, make a core with
`FluxCore.new` and call its methods with a colon:

```luau
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local flux = require(ReplicatedStorage.Packages.flux)

local actions = flux.defineActions({
	jump = flux.bool(),
	move = flux.direction2d({ modifiers = { flux.deadZone(0.1) } }),
})

local contexts = flux.defineContexts({
	gameplay = {
		bindings = {
			jump = { Enum.KeyCode.Space, Enum.KeyCode.ButtonA },
			move = { Enum.KeyCode.Thumbstick1 },
		},
	},
})

local core = flux.FluxCore.new({ actions = actions, contexts = contexts })
local handle = core:register({ contexts = { "gameplay" }, parent = Players.LocalPlayer })
local input = core:getState(handle)

RunService.PreSimulation:Connect(function(deltaTime)
	core:update(deltaTime)

	if input:justPressed("jump") then
		print("jump")
	end
end)
```

## Define actions

An action says what the player wants to do and which type of value it gives. It
does not name a key.

```ts
import {
	bool,
	deadZone,
	defineActions,
	direction2d,
	hold,
	implicit,
	position2d,
} from "@rbxts/flux";

const actions = defineActions({
	aim: position2d(),
	heavyAttack: bool({
		triggers: [implicit(hold({ attempting: 0.2, oneShot: true, threshold: 0.5 }))],
	}),
	jump: bool(),
	move: direction2d({ modifiers: [deadZone(0.1)] }),
});
```

- Modifiers run in the order of the list, before the triggers.
- Wrap each trigger in `implicit`, `explicit` or `blocker`. All implicit
  triggers must pass, one explicit trigger is enough, and a blocker stops the
  action.

## Define contexts

A context binds physical inputs to actions for one situation, such as gameplay
or a menu.

```ts
import { defineContexts } from "@rbxts/flux";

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
	menu: {
		bindings: { jump: [Enum.KeyCode.Return] },
		priority: 2000,
		sink: true,
	},
});
```

A context with a higher `priority` gets input first. A context with `sink` stops
the input of all contexts below it.

## Create a core

A core holds the actions and contexts. Register each consumer with the contexts
that it starts with, update the core one time each frame, and read the actions
through the handle. Use one core for the whole game, because the handles of two
cores can have the same number.

```ts
import { FluxCore } from "@rbxts/flux";
import { Players, RunService } from "@rbxts/services";

const core = new FluxCore({ actions, contexts });
const handle = core.register({ contexts: ["gameplay"], parent: Players.LocalPlayer });
const input = core.getState(handle);

RunService.PreSimulation.Connect((deltaTime) => {
	core.update(deltaTime);

	if (input.justPressed("jump") && input.claim("jump")) {
		print("jump");
	}

	print(input.direction2d("move"));
});
```

- `register` makes the input instances in a folder with the name `input` below
  the parent. `unregister` destroys them, and `destroy` does this for every
  handle. The empty folder stays.
- When two active contexts bind one action, the context with the higher priority
  supplies its value. The context that started last wins a tie.
- `addContext` starts a context and `removeContext` ends it. An action that no
  active context binds reads as no input.
- Read an action before you claim it. A claim hides the action from every later
  read in the frame, your own reads too.
- `registerAs` uses a handle that you already have, such as an entity ID.
- `simulateAction` replaces the input of one action for the next update, which
  is useful in a test.

## Capture an action

A capture takes an action away from the other readers until you release it, for
example while a dialog is open.

```ts
const confirm = core.getState(handle).capture("jump");

if (confirm.justPressed()) {
	print("confirmed");
}

confirm.release();
```

- The newest capture of an action reads its real state. All other readers see no
  input.
- When a capture interrupts a press, the reader that loses it reads `canceled`
  for one frame and no `justReleased`.
- After a release during a press, nobody reads the action until the player lets
  go.
- `debugCaptures` lists who holds an action. It needs `debug: true` in the
  options of `FluxCore` and `_G.__DEV__` set to `true`.

The reasons for these rules are in the decisions on
[claims](../../docs/adr/0003-claim-aware-reads.md),
[captures](../../docs/adr/0004-capture.md),
[contexts that share an action](../../docs/adr/0005-per-context-action-resolution.md)
and [rebinds](../../docs/adr/0006-binding-overrides-per-platform.md).

## Read instances that the server made

When the server registers a player, the client reads the replicated instances
with `subscribe` in place of `register`.

```ts
const [clientHandle, cancel] = core.subscribe({
	contexts: ["gameplay"],
	parent: Players.LocalPlayer,
});
```

- An action reads as no input until its instances arrive. With `debug: true` in
  the options of `FluxCore` and `_G.__DEV__` set to `true`, a long wait gives a
  warning.
- `unregister` does not destroy the instances of the server.
- A core can have one subscribed handle for each parent. When a player needs
  more than one, the server registers each handle with its own Folder below the
  player.
- `addContext` works on this handle too, and uses the context of the server when
  there is one. With `replication: { transport: "native" }` in the options of
  `FluxCore` it throws.
- You cannot rebind this handle. Rebind the handle that `register` gave.

## Rebind an action

A rebind replaces the bindings of an action for one handle, in every context
that binds the action.

```ts
core.rebind({ action: "jump", bindings: [Enum.KeyCode.F, Enum.KeyCode.ButtonY], handle });
core.rebindForPlatform({
	action: "jump",
	bindings: [Enum.KeyCode.ButtonX],
	handle,
	platform: "gamepad",
});
core.rebindForPlatform({ action: "jump", bindings: [], handle, platform: "keyboard" });

core.resetBindingsForPlatform({ action: "jump", handle, platform: "keyboard" });
core.resetAllBindings(handle);
```

- `rebind` replaces the bindings of all platforms, touch too. A platform that is
  not in the list has no binding after it.
- `rebindForPlatform` leaves the other platforms as they are. It does not take
  `"touch"`.
- An empty list removes the bindings. A reset brings back the bindings of the
  code.

Save the changes of the player with `serializeBindings`, and give them back with
`loadBindings`:

```ts
const saved = core.serializeBindings(handle);
core.loadBindings(handle, saved);
```

- The state holds only what the player changed. All other bindings follow the
  code, also after an update of your game.
- The state holds `EnumItem` values, and a `GuiButton` when you rebind an action
  to one. Change them to data that your store accepts.

A settings screen reads the bindings that apply now:

```ts
const query = { action: "jump", context: "gameplay", handle, platform: "keyboard" } as const;
const keys = core.getBindingsForPlatform(query);
const origin = core.getBindingOrigin(query);
```

The origin is `"default"`, `"override"` or `"undeclared"`. Use it when the list
is empty: `"override"` means that the player removed the bindings, and
`"undeclared"` means that the context does not have the action. Without a
context name, a read uses all active contexts.

## Read the input platform

A platform is `"keyboard"`, `"gamepad"` or `"touch"`. Read the one that the
player uses now, and show the bindings that belong to it.

```ts
import { getInputPlatform, onInputPlatformChanged } from "@rbxts/flux";

function showJumpKeys(): void {
	print(core.getBindingsForPlatform({ action: "jump", handle, platform: getInputPlatform() }));
}

showJumpKeys();
const disconnect = onInputPlatformChanged(showJumpKeys);
```

Call `getInputPlatform` from client code: on the server it throws, unless an
override is set. `setInputPlatformOverride("gamepad")` forces the platform for
every reader, and `setInputPlatformOverride(undefined)` follows the device
again.

## License

[MIT](https://github.com/christopher-buss/flux/blob/main/LICENSE)
