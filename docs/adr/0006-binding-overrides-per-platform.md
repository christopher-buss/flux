---
status: accepted
---

# Binding overrides per platform

A **Binding Override** belongs to one **Action** and one **Platform**, and not
to an Action alone. A player who **Rebinds** the gamepad says nothing about the
keyboard. With one list for each Action, the save would also hold the keyboard
**Bindings** of that day, and a later change of the keyboard default would never
reach that player.

- **No override means the default.** A Platform with no override follows the
  Bindings that the code declares, also after an update of the game. A reset
  thus only deletes the override.
- **An empty override means Unbound.** The player removed the Bindings on
  purpose. A save keeps the difference between empty and absent.
- **Touch changes only with the whole Action.** A touch Binding can hold a
  `GuiButton`, which cannot go in a save. A Rebind for one Platform takes the
  keyboard or the gamepad and leaves touch as it is.

A Rebind for one Platform must know the Platform of each declared Binding, and a
wrong answer deletes input. Touch is thus recognized by its own fields and key
codes, and is not what remains when nothing else fits. A Binding with no input
source is an error when a core is made, and in a Rebind or a load. The function
that classifies a Binding never throws, so a settings screen can call it for
each Binding.

An empty list of Bindings has two causes: the Action is Unbound, or the
**Context** does not declare it. `getBindingOrigin` tells them apart. When a
Context is named, its declaration comes first, because an override does not
apply where the Context has no instance for the Action. When no Context is
named, the override comes first.

## Considered options

- **One list for each Action, merged on write.** Rejected: the save cannot say
  which Platform the player changed, so it stops later defaults.
- **One list for each Action, with entries equal to the default dropped on
  load.** Rejected: an Unbound Platform looks the same as a default one.
- **A fourth Platform for a Binding that does not fit.** Rejected: only a
  Binding with no input source does not fit, and that is a mistake to report.
- **A classification that throws.** Rejected: one malformed Binding in a save
  would stop a whole settings screen.
- **`undefined` from `getBindings` for an Action that is not declared.**
  Rejected: every caller would handle a case that one screen needs.
- **Remove only the instances of one Platform on a Rebind.** Rejected: the
  instances would need a Platform too. A Rebind makes all Bindings of the Action
  again from the overrides and the defaults.

## Consequences

- An Action with an override lists its Bindings by Platform, in one fixed order,
  and not in the order of the code. The order is thus the same after a save and
  a load.
- A Binding in an override belongs to the Platform that the player chose. A
  gamepad key that the player puts on the keyboard stays there.
- `classifyBinding` gives `"keyboard"` for a Binding with no input source,
  because it must give an answer. Such a Binding can come from a save, and fails
  when flux loads it.
- `FluxCore` freezes the binding arrays of its Contexts, because a read can
  return them. A caller cannot change them after that.
- An override applies to each Context that declares the Action, also to one that
  starts later and to an instance that arrives later.
