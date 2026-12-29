---
status: accepted
---

# Capture of an action

A **Consumer** can need an **Action** for many frames: a dialog owns `confirm`
while it is open. A **Claim** ends with its frame, so the dialog would claim
again in each frame, at the correct point between the update and the other
readers. Nothing shows that order in the code, and a mistake in it lets the
input through.

A **Capture** thus holds one Action until its Consumer releases it.
`state.capture(action)` returns a token, and the token is the reader:
`token.pressed()` gives the real state, and every other Consumer reads the
Action as inert. The `raw` reads ignore a Capture, as they ignore a Claim
([ADR 0003](0003-claim-aware-reads.md)).

| Tool                        | Applies to         | Lasts          | Winner              |
| --------------------------- | ------------------ | -------------- | ------------------- |
| **Context** with a **Sink** | all Contexts below | while active   | the higher priority |
| Claim                       | one Action         | one frame      | the first to claim  |
| Capture                     | one Action         | until released | the newest Capture  |

Captures of one Action stack. Only the newest token reads the real state. When
it is released, the token below it reads again in the same frame, so the Action
never has a frame with no owner. Tokens can be released in any order, because a
user interface does not promise the order in which its parts close.

A Capture can start or end while the player holds a button:

- **A release drains.** The press that is in flight stays hidden from everyone
  until the value is zero, so it does not reach the reader below. A new Capture
  ends the drain and reads the press. This is how one Consumer hands a press to
  another.
- **The reader that loses the press reads `canceled` for one frame.** It does
  not read `justReleased`: an interrupted press is not a completed one. The
  reader that gets the Action back does not read `justPressed`.
- **A viewport position is never in flight.** A mouse pointer always has a
  position, so a drain on it would not end.

A Capture belongs to one **Handle** and does not replicate.

## Considered options

- **A priority for each Capture, so that gameplay can outrank a dialog.**
  Rejected: gameplay needs the Action back when the dialog closes, and the
  release does that. With a priority, a focused button could do nothing, with no
  sign of the cause. The options parameter of `capture` leaves room for one.
- **A helper that claims in each frame.** Rejected: it keeps the hidden order,
  and its own Claim hides the Action from the Consumer that it works for.
- **A Context for the owner.** Rejected: one Action has one state, so a Context
  cannot hide it from other readers.
- **One holder, with an error or no effect for the second.** Rejected: the
  second Consumer gets nothing while the first one still takes the input.
- **A release that skips the drain.** Rejected: it brings back the leak that the
  drain stops, and no Consumer needs it.

## Consequences

- `justReleased` can be missing after a press that a Capture interrupts. A
  Consumer that acts on it also handles `canceled`.
- Each Action remembers one interrupted reader. When two Captures start or end
  in one frame, only the last reader reads `canceled`.
- A Capture can start before the update that begins the next frame. The cancel
  thus lasts until its reader sees it or one full frame passes. A Claim counts
  as seen. The `canceled` read of the interrupted reader changes this state; the
  read of another Consumer does not.
- The drain watches the value and not the **Trigger State**, because a
  **Trigger** can stop firing while the button is still down.
- A Consumer that does not release its token blocks the Action. `debugCaptures`
  lists the holders in development mode only, so that game code cannot use it as
  a priority system.
