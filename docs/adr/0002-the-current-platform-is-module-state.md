---
status: accepted
---

# The current platform is module state

The **Current Platform** is a property of the client, not of one flux core. It
is thus module state behind three functions, `getInputPlatform`,
`onInputPlatformChanged` and `setInputPlatformOverride`, and not a method of a
core. A module that only maps a key to an image needs the platform and has no
reason to hold a core. A **Platform Override** for each core would reach only
some readers, and a forced platform that some readers do not see is worse than
none.

- **One place applies the override.** The read and the change signal resolve the
  platform through the same function, so no reader can tell a forced platform
  from a real one. Device changes and override changes also publish through one
  path, which compares the platform with the last one that it published.
- **Off the client, a read throws.** There is no device to read, and a plausible
  `"keyboard"` would show the wrong images with no error. The override comes
  first, so a forced platform gives an answer anywhere. A subscription never
  throws; off the client it hears override changes only.
- **The device is a Port.** The signal gets an `InputPlatformSource`, so its
  rules run in a test against a plain object. The engine Adapter of that Port
  gets the Roblox services as a parameter, so a test gives it fake services and
  needs no module mock.

## Considered options

- **A method of the core.** Rejected: see above.
- **Read `UserInputService.PreferredInput` on each call, with no change
  signal.** Rejected: a UI must know when the platform changes.
- **Bindings of the Current Platform by default.** Rejected: a caller that asks
  for the bindings of an action would get a shorter list, with nothing at the
  call site that shows why. The caller passes the platform.

## Consequences

- All code on one client shares the override and the listeners. A test that sets
  an override must clear it.
- A shared module that calls `getInputPlatform` when it loads throws on the
  server. Call it from client code.
- A `PreferredInput` item that flux does not know reports `"keyboard"`, as
  `classifyBinding` does for a **Binding** that it cannot place.
