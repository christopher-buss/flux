# Flux

Typed layer over the Roblox Input Action System. **Consumers** register for
named **Actions**, the active **Contexts** decide which physical inputs reach
them, and a **Pipeline** turns raw input into **Action State** each frame.

## Language

### Actions and values

**Action**: A named, typed input intent that a **Consumer** can read, such as
jump, move or aim. It is not a key. _Avoid_: input, command, event, control

**Action Type**: The kind of value that an **Action** produces: a boolean, a
direction in one, two or three dimensions, or a position in the viewport.
_Avoid_: value kind, signal type

**Action State**: The result of an **Action** for one **Handle** in one frame,
which a **Consumer** reads. _Avoid_: input state, snapshot, result

**Neutral Value**: The value that an inert read of an **Action** gives. Its
**Action Type** alone decides it. _Avoid_: default value, zero value, empty
value

**Raw Input**: The value of an **Action** after its **Modifiers** but before its
**Triggers**, with every **Claim** and **Capture** ignored. _Avoid_: live input,
direct input, unprocessed input

### Bindings and contexts

**Binding**: A link from a physical input, such as a key, a button or a set of
direction keys, to an **Action**. _Avoid_: keybind, mapping, control, hotkey

**Rebind**: To replace the **Bindings** of an **Action** while the game runs.
The result is a **Binding Override**. _Avoid_: remap, reassign

**Binding Override**: The **Bindings** that a player chose for one **Action** on
one **Platform**, in place of the ones that the code declares. _Avoid_: custom
binding, saved binding

**Platform**: The class of device that a **Binding** is for: keyboard, gamepad
or touch. _Avoid_: device, scheme, input type, input method

**Current Platform**: The **Platform** that the player uses now. It is a
property of the player's device, where a **Platform** is a property of a
**Binding**. _Avoid_: input mode, input method, active platform, device state

**Platform Override**: A forced **Current Platform** that replaces the real one
for every reader. _Avoid_: platform mock, forced input, debug platform

**Unbound**: Said of an **Action** whose **Bindings** the player removed on a
**Platform**. An Action with no **Binding Override** is not Unbound. _Avoid_:
empty, cleared, disabled, unassigned

**Context**: A named set of **Bindings** for one situation, such as gameplay or
a menu. Only an active Context gives input to a **Handle**. _Avoid_: scheme,
layer, mode, profile, mapping

**Priority**: The order of **Contexts**. The Context with the higher number gets
input first. _Avoid_: rank, weight, z-index

**Sink**: Said of a **Context** that removes every Context with a lower
**Priority** from the frame. An **Action** declared only below a Sink reads
inert, also as **Raw Input**. _Avoid_: block, swallow, capture, absorb

**Resolution**: The choice, each frame, of the **Context** that supplies the
value of an **Action** that several active Contexts declare. _Avoid_:
arbitration, fallback, merging

**Winning Context**: The **Context** that **Resolution** chose for an
**Action**. _Avoid_: owner, source context

### Triggers and modifiers

**Trigger**: A gate with state that decides when an **Action** fires, from the
strength and the timing of its input. _Avoid_: condition, gate, rule

**Trigger Factory**: What an **Action** declares in place of a **Trigger**. Each
**Handle** makes its own Trigger from it, so no two Handles share state.
_Avoid_: trigger builder, trigger constructor

**Trigger State**: The outcome of a **Trigger** in one frame: none, ongoing,
triggered or canceled. _Avoid_: phase, status

**Trigger Type**: How a **Trigger** takes part in its **Action**: implicit (all
must pass), explicit (one is enough) or blocker (it stops the Action). _Avoid_:
trigger mode, combinator

**Modifier**: A transform with no state that changes the value of an **Action**
before its **Triggers** see it. _Avoid_: filter, transform, processor

**Pipeline**: The path of a value in one frame: from the input, through
**Modifiers** and **Triggers**, to **Action State**. _Avoid_: chain, flow, stack

### Consumers and handles

**Consumer**: Anything that registers for input and reads **Action State**, such
as a player, an entity or a UI panel. _Avoid_: subscriber, listener, owner,
actor

**Handle**: The opaque identifier of a registered **Consumer**. _Avoid_: id,
entity, player, token

**Handle Key**: The identifier that an integration, such as one for an ECS, uses
for a **Consumer**. Each one maps to one **Handle**. _Avoid_: id, entity, ref

**Owned Handle**: A **Handle** whose input instances flux made and drives.
_Avoid_: local handle, server handle

**Subscribed Handle**: A **Handle** that reads input instances that the server
made. _Avoid_: remote handle, mirror handle, client handle

**Claim**: A mark that the input of an **Action** is used for the rest of the
frame. The Action then reads inert for every later reader. _Avoid_: lock,
reserve, grab, exclusive ownership

**Capture**: A hold on an **Action** that one **Consumer** keeps until it
releases it. The holder reads the real state, and every other Consumer reads
inert. _Avoid_: lease, reservation, hold, lock, standing claim
