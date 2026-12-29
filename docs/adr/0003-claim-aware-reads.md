---
status: accepted
---

# Claim-aware reads

A **Claim** marks the input of an **Action** as used for the rest of the frame.
Each processed read of a claimed Action, such as `justPressed`, `getState` or
`currentDuration`, gives `false`, `0` or the **Neutral Value**. Only the reads
that start with `raw` ignore a Claim, because raw means before the **Triggers**
and before every Claim.

A **Consumer** reads first and claims second, and the order in which Consumers
run gives them their priority:

```ts
if (input.justPressed("interact") && input.claim("interact")) {
	// Later consumers see no press in this frame.
}
```

A Consumer claims only the input that it used. To own an Action whether it has
input or not is the job of a **Context** with a **Sink**, or of a **Capture**
([ADR 0004](0004-capture.md)).

## Considered options

- **Reads that ignore a Claim, with the rule to check `isAvailable` first.**
  Rejected: a Consumer that forgets the check fires a second time, and nothing
  reports it.
- **A read that also claims, such as `consume`.** Rejected: read-then-claim is
  one expression already, and each read would need a second form.
- **An action config that claims on the first read.** Rejected: a read would
  then change the state, so a debug overlay would take the input. The first
  reader would win, and not the first Consumer that used the input.

## Consequences

- A Claim holds no owner. A Consumer that claims before it reads hides the input
  from itself.
- A Claim ends when the next frame starts, so a Consumer of continuous input
  claims again in each frame. When only the frame of the press was claimed,
  later Consumers see `justReleased` with no `justPressed` before it.
- The update of a frame removes each Claim made before it.
