# @rbxts/flux-react

`@rbxts/flux-react` is a package used to read the actions, contexts, bindings
and input platform of `@rbxts/flux` in React components. The terms are in the
[Flux glossary](../../GLOSSARY.md).

- Hooks that know the names and value types of your actions and contexts.
- A selector for each read, so a component renders again only when its value
  changes.
- One commit for each frame, for all components that read flux.
- Captures that last while a component is mounted, such as a dialog that owns
  `confirm`.
- The bindings of an action, for key hints and a rebind menu.
- Reads of a second handle, such as the one of a vehicle that the player drives,
  next to the default one.
- The input platform that the player uses now.
- Support for a source with its own handle type, such as an ECS integration.

## Install

```bash
npm install @rbxts/flux-react @rbxts/flux @rbxts/react @rbxts/react-roblox
```

## Make the hooks

Make the hooks one time, from the types of your actions and contexts:

```ts
import { FluxReact } from "@rbxts/flux-react";

import type { actions, contexts } from "./input";

export const {
	flush,
	FluxProvider,
	useAction,
	useActiveContext,
	useBindings,
	useCapture,
	useCaptureAction,
	useFluxCore,
	useFluxHandle,
	useInputPlatform,
} = new FluxReact<typeof actions, keyof typeof contexts>();
```

Give the core and a handle to the provider, and call `flush` after each update
of the core:

```tsx
import React from "@rbxts/react";
import ReactRoblox from "@rbxts/react-roblox";
import { Players, RunService } from "@rbxts/services";

const handle = core.register({ contexts: ["gameplay"], parent: Players.LocalPlayer });
const root = ReactRoblox.createRoot(new Instance("Folder"));

root.render(
	<FluxProvider core={core} handle={handle}>
		<App />
	</FluxProvider>,
);

RunService.PreSimulation.Connect((deltaTime) => {
	core.update(deltaTime);
	flush();
});
```

- Without `flush`, the components do not see a new action state or a context
  that started or ended.
- Use `ReactRoblox.createRoot`. On a legacy root, two components can show
  different values for a short time, and nothing reports it.
- `flush` updates the components of every provider that comes from the same
  `FluxReact`.
- Register a handle before you render a component that reads it. With
  `_G.__DEV__` set to `true`, the hooks throw for a handle that was never
  registered. Without it, they read that handle as no input.
- A component can stay mounted after you unregister its handle: the hooks read
  no input. When you register the handle again, its input shows after the next
  `flush`.

## Use another source

The provider takes any `FluxSource`, and the hooks then use the handle type of
that source. With `@rbxts/flux-jecs`, the handle is an entity:

```ts
import type { FluxJecs } from "@rbxts/flux-jecs";

export const { FluxProvider, useAction } = new FluxReact<
	typeof actions,
	keyof typeof contexts,
	FluxJecs<typeof actions, typeof contexts>
>();
```

Give the Jecs wrapper as `core` and the entity as `handle`. After you delete
that entity, the components that read it show no input. Give the provider the
new entity, such as after a respawn, to show input again.

## Read an action

```tsx
function JumpLight(): React.ReactNode {
	const isJumping = useAction((state) => state.pressed("jump"));

	return <frame Visible={isJumping} />;
}
```

- Select a value, and not the state itself. The state is the same object in each
  frame, so a component that selects it never renders again.
- A selector that makes a new table renders the component again at each flush.
- Give a handle first to read that handle:
  `useAction(vehicle, (state) => state.pressed("boost"))`. The context hooks
  take a handle in the same way. The capture and binding hooks take it in an
  object: `useCapture({ action: "boost", handle: vehicle })`.

## Capture an action

`useCapture` takes an action away from the other readers while the component is
mounted, and returns the token that reads it. `useCaptureAction` shows a value
of that token:

```tsx
function ConfirmButton({ isFocused }: { readonly isFocused: boolean }): React.ReactNode {
	const confirm = useCapture("confirm", { enabled: isFocused });
	const isConfirming = useCaptureAction(confirm, (token) => token.pressed());

	return <textbutton Text={isConfirming ? "Confirming" : "Confirm"} />;
}
```

- A read of the token during a render does not render the component again. Use
  `useCaptureAction` for a value that you show.
- When two components capture one action, the newest one reads it. The other one
  reads it again after the newest one unmounts.
- When a capture ends during a press, the token reads `canceled` for one frame.
  It does not read `justReleased`.
- A capture ends with its handle. When you register the handle again, the
  component captures again after the next `flush`.

The rules of a capture are in the
[decision on captures](../../docs/adr/0004-capture.md).

## Show the bindings of an action

```tsx
function JumpHint(): React.ReactNode {
	const [binding] = useBindings("jump", useInputPlatform());

	return <textlabel Text={`Jump: ${tostring(binding)}`} />;
}
```

- A rebind shows after the next `flush`.
- Without a platform, you get the bindings of all platforms.
- A binding is a key code or a table with the config of the binding.

## Read and change contexts

```tsx
function MenuButton(): React.ReactNode {
	const core = useFluxCore();
	const handle = useFluxHandle();
	const isMenuOpen = useActiveContext("menu");

	return (
		<textbutton
			Event={{
				Activated: () => {
					if (isMenuOpen) {
						core.removeContext(handle, "menu");
					} else {
						core.addContext(handle, "menu");
					}
				},
			}}
			Text={isMenuOpen ? "Close" : "Open"}
		/>
	);
}
```

`useInputContext` also gives the actions, the priority and the sink of a
context.

## Read the input platform

`useInputPlatform` follows the device that the player uses. It needs no provider
and no `flush`. Render it from client code: on the server it throws, unless
`setInputPlatformOverride` set a platform.

The choice of the store hook, and the need for a concurrent root, are in the
[decision on the store hook](../../docs/adr/0007-the-store-hook-of-react-on-a-concurrent-root.md).

## License

[MIT](https://github.com/christopher-buss/flux/blob/main/LICENSE)
