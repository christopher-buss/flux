---
status: accepted
---

# Per-handle trigger state

An action config is written once, and every **Handle** on a core shares it. A
trigger keeps state in a closure, so one trigger in the config would share that
state between all handles: with a one-shot hold, the handle that updates first
takes the fire and the others read `none`. A server that drives one handle for
each player hits this first.

Triggers are thus declared as **Trigger Factories**. `hold`, `tap` and
`doubleTap` return `() => Trigger`, `implicit`, `explicit` and `blocker` carry
that factory in `TypedTrigger.create`, and each handle makes its own triggers
from it. State cannot be copied out of a closure later, so the place that makes
the closure is the only place that can separate the handles.

`Trigger.reset` runs when an action stops being evaluated: no active **Context**
declares it, or its input instance is missing. A release is not a reset.
`doubleTap` measures the gap between two presses, so a reset on release would
make a double tap impossible. A trigger that needs the release sees a magnitude
of `0` in `update`, as `hold` does.
