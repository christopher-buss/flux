---
status: accepted
---

# Per-context action resolution

Several **Contexts** can declare the same **Action**. The engine needs an
`InputAction` instance in each of them, so one Action has several instances that
could supply its value.

**Resolution** thus runs in each frame: the active Context with the highest
**Priority** that has an instance for the Action is the **Winning Context**. The
most recently activated Context wins a tie. A Context below a **Sink** takes no
part.

The **Action State** belongs to the Action and not to a Context. Held time and
**Trigger** progress continue when the Winning Context changes, so a player who
holds a stick while a menu closes feels no break. They reset when no active
Context declares the Action.

## Considered options

- **One instance for each action name, from the first Context that declares
  it.** Rejected: the Action reads as inert when that Context ends, also when
  another active Context declares it, and table order picks the winner.
- **Change that one instance when a Context ends.** Rejected: the rule would sit
  in each activation and deactivation, and a **Subscribed Handle**, which finds
  its instances later, would need a second copy of it.
- **Merge the values of all active Contexts.** Rejected: held time and Trigger
  progress would mix two inputs, and Priority would lose its meaning.
- **The first active Context in the list wins.** Rejected: it ignores Priority.
- **Reset the state when the Winning Context changes.** Rejected: it drops an
  input that the player still holds.

## Consequences

- Instances are stored by Context and then by Action.
- The active Contexts keep their activation order, because a tie needs it.
- On a Subscribed Handle, a Context with no replicated instance yet does not
  win. A lower Context that has one supplies the value until then.
