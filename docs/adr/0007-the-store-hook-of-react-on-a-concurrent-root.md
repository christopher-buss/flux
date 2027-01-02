---
status: accepted
---

# The store hook of React on a concurrent root

The React hooks of flux read a store: the update signal of a provider, or the
**Current Platform**. React has a hook for this, `useSyncExternalStore`, but not
every React for Roblox has it. Flux chooses one time, when its module loads: the
hook of React when the running React has it, and a shim of its own when it does
not. A consumer whose React gains the hook thus changes nothing in flux.

- **The check reads React through a local type.** That type says that the hook
  can be absent, which is the truth for flux. Flux does not add the hook to the
  types of `@rbxts/react`, because a React that has it declares it already, and
  two declarations collide.
- **The root must be concurrent.** The hook of React schedules one update for
  each component. On a legacy root each update commits alone, inside the
  listener, so one component shows the new value while the next one shows the
  old value. On a concurrent root all updates of one change commit together.
- **The shim has one subscription for each store.** A component that reads a
  store during a render can be out of date when it commits, and only a
  synchronous flush corrects it. One subscription tells all components inside
  one flush, so one change gives one commit. The hook of React needs none of
  this, because its reconciler does the same work.

The two hooks commit at different times. The shim commits before the change of
the store returns. The hook of React commits when the reconciler runs next. Only
`flush` promises a commit before it returns, because it opens the synchronous
flush itself. A test of any other hook thus lets React finish its work before it
reads the result, and a test that needs the time of the shim calls the shim by
its name.

## Considered options

- **Always the shim.** Rejected: a consumer whose React has the hook would not
  get its check before the commit, which code outside the reconciler cannot do.
- **The shared subscription in front of the hook of React too.** Rejected: it
  helps only on a legacy root, and `ReactRoblox.createRoot` gives the same
  result at no cost.
- **An option that forces the shim.** Rejected: it is one more path to test, and
  a consumer who looks for a fault can install a different React.
- **An error when the root is not concurrent.** Rejected: a hook cannot see the
  mode of its root, so flux would have to guess it.
- **A second copy of React, with the hook, for the tests.** Rejected: it needs
  patches that each update of React can break. The choice is a function that
  takes React as a parameter, so a test gives it a React with the hook and one
  without it.

## Consequences

- A consumer on a legacy root gets no error, and can see components that
  disagree for a short time.
- In development the shim throws when a snapshot is not cached. The hook of
  React only warns.
- The hook of React also takes a snapshot for the server. Flux does not model
  it, because React for Roblox has no hydration.
