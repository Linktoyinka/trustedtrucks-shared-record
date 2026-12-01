# Architecture

The demo is a Next.js App Router project exported as static HTML. All logic lives in typed, framework-free modules under `src/domain`, and the React components under `src/components` only render what those modules decide.

```
src/domain/
  roles.ts        the five acting capacities: profile, tier, purpose, scope, validity
  state.ts        the shipment state, split into independent dimensions
  conditions.ts   named state conditions shared by policy and machine
  policy.ts       who may see each field and event, who may perform each action, and why
  machine.ts      when an action may happen and what it changes
  eligibility.ts  policy plus machine: one answer per capacity and action
  chain.ts        the SHA-256 hash chain and its verification
  shipment.ts     sample record values, resolved from state
  seed.ts         events already on the record when the scenario opens
  stages.ts       the shipment's progress as stages, each with its step and capacity
  changes.ts      what one step changed for one party, in plain words
```

`stages.ts` and `changes.ts` are read-only presentation helpers. They never decide whether a step may happen: every button they describe still goes through `eligibility()` and `transition()`.

## The permission policy

`policy.ts` exports one object per concern:

- `FIELDS`: for each of 23 fields, a label, a group and an `access` rule per capacity.
- `EVENT_ACCESS`: the same kind of rule per audit event type.
- `ACTIONS`: for each action, the capacities that hold the authority and why.

A rule is one of three shapes:

```ts
{ see: true,  because: 'Needed to deliver and to obtain the signed POD.' }
{ see: false, because: 'Personal contact details stay with the forwarder’s dispatch.' }
{ see: 'once', when: 'invoiceFinalised', because: '…', until: 'Purpose-bound access opens when…' }
```

`visibility(field, role, state)` and `eventVisibility(type, role, state)` resolve a rule against the current state and return `{ visible, reason }`. The record view shows the value or a redaction bar with the reason; the matrix prints the rule itself. Because both read the same object, the matrix cannot drift from what the record shows, and a test checks every cell.

Fingerprints in the audit trail are never withheld. A capacity that cannot read a summary can still verify the whole chain.

## The state machine

The shipment is not one status flag. `ShipmentState` keeps separate dimensions:

| Dimension  | Values                                   |
| ---------- | ---------------------------------------- |
| Movement   | confirmed, inTransit, arrived, delivered |
| Customs    | inTransit (T1 open), hold, released      |
| Acceptance | pending, accepted                        |
| Receivable | none, invoiced, financed                 |
| Dispute    | none, open, resolved                     |

A settlement hold is derived from an open dispute, never set by hand, so it cannot get out of step.

`transition(state, command, actor)` is pure. It checks the action's preconditions (`REQUIRES`, built from named conditions such as `customsReleased` or `noSettlementHold`), returns a new state, a summary sentence and an event type, and moves the scenario clock. If a precondition fails it returns the unmet conditions instead, so an invalid transition cannot reach the record whatever the UI does.

The main path:

```
confirmPickup → reportArrival (customs hold) → clearCustomsHold → uploadPod
  → acceptDelivery → raiseInvoice → financeInvoice
```

And the dispute branch after acceptance:

```
raiseDispute (settlement hold, acceptance kept) → addEvidence (E0, E1, E2)
  → resolveDispute (needs an E1 or E2 item) → hold lifted, financing allowed
```

`eligibility(role, action, state)` asks the policy first (does this capacity hold the authority?) and the machine second (is it time?). The store checks it again before every step, whatever the button said.

## The hash chain

Each event body is `{ seq, at, type, actor, person, capacity, summary }`. `canonical()` serialises it with a fixed key order, and

```
hash = SHA-256(previousHash + "\n" + canonical(event))
```

with a genesis value of 64 zeros for the first event. The hashing uses `crypto.subtle`, so the same code runs at build time in Node (the three seed events are hashed then) and in the browser for every new action.

`verifyChain` walks the events from the start. For each one it checks that `prev` equals the previous event's hash (a broken link means an event was removed, inserted or re-hashed) and that recomputing the hash from the event's content gives the stored hash (a mismatch means the content was edited). It reports the first event that fails.

The "Tamper with event 1" control changes a past summary without re-hashing, to show what verification catches. Nothing here is anchored to a ledger; it illustrates the idea of retained, verifiable context.

## Components

```
src/components/
  Workspace.tsx      lays out the page and wires the store to everything below
  useShipment.ts     the store: viewer, state, chain, steps taken, last step
  Intro.tsx          the plain headline, the route and the five companies
  StageList.tsx      the main control: stages, branch choices, side steps, hold notice
  StepFeedback.tsx   in the stage just done: the event and what changed for the viewer
  SeeItAs.tsx        five tabs for viewing the record as one party, plus its profile
  RecordView.tsx     the record as the viewer sees it: values, redactions and reasons
  ProofCheck.tsx     end of the stages: verify the chain, tamper with event 1, start again
  useChainCheck.ts   verification state shared by the proof check and the audit trail
  AuditTimeline.tsx  "Proof: the audit trail", filtered, newest first
  PermissionMatrix.tsx "Reference: who sees what, who does what"
```

Viewing and acting are separate. The store's `viewer` decides what the record, the audit summaries and the change sentences show; it never decides who acts. Each stage button carries its own acting capacity, `perform(command, actor)` checks eligibility for that capacity, and the audit event records it. One action, one acting capacity.

The store keeps the last step (action, actor, state before and after, new event). `StepFeedback` renders it inside the stage the action belongs to (`STAGE_OF`), and the record highlights the fields `changesFor(viewer, before, after)` reports as opened or changed. Switching the viewer after a step recomputes both for the new party.

The dispute branch is placed from the order of the steps taken: after acceptance, after the invoice or after financing, whichever came last before the dispute was raised.

## UI notes

- Layout: on phones the See it as tabs come first, then the stage list, then the record; on wide screens the stages are on the left and the tabs and record on the right (CSS grid areas, one DOM order). The tab row scrolls sideways inside itself on phones; the page never does.
- Actions run through a small promise queue so two quick clicks never hash against the same predecessor.
- After a step, focus moves to the heading of the stage that is now current, or to the proof check at the end. Results are announced in one polite live region, including what changed for the viewer.
- The tabs follow the ARIA tabs pattern: `role="tablist"`, roving `tabindex`, arrow keys, Home and End, automatic activation, and the record as the `tabpanel`.
- Highlights of changed fields respect `prefers-reduced-motion`: a static edge instead of an animation.
- The permission matrix mounts when it nears the viewport and renders only the layout that fits: a table on wide screens and collapsible stacked groups on phones. Sections below the fold use `content-visibility: auto`.
- Status is always text plus an icon, never colour alone. Reasons are disclosed with real buttons (`aria-expanded`, `aria-controls`).
