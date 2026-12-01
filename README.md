# One shipment, every side

A working concept for TrustedTrucks: one road shipment, TT/00241 from Rotterdam to Berlin, shared by five companies. Each sees only what it needs. Move the shipment forward, or look at it through anyone's eyes.

Live: https://trustedtrucks-shared-record-concept.vercel.app

All data is sample data. Concept by Abdullahi Afolabi. Not affiliated with TrustedTrucks or Konfidio.

## What you can do

- **Move the shipment forward.** The stage list is the main control: pickup, arrival in Berlin (with an optional delay note), customs cleared, proof of delivery, delivery accepted, invoice raised, invoice financed. The current stage says what happens and who does it, and its one button names the capacity it acts in, such as "Carrier driver: Confirm pickup". Done stages collapse to a tick and one line; later stages say what they wait for.
- **Take the dispute branch.** After acceptance there are two ways forward: "Raise invoice" or "Raise a dispute". A dispute puts a settlement hold on payment while the acceptance stays on record. Add evidence in plain-language tiers (E0 a party's own word, E1 backed by a document, E2 confirmed independently), resolve it once there is E1 or E2, then invoice and finance. Financing is visibly blocked while the hold is on.
- **See it as anyone.** Five tabs (Shipper, Forwarder dispatcher, Carrier driver, Factoring partner, Customs broker) show the record through that party's eyes: "Viewing as the Factoring partner: 7 of 23 fields visible." Viewing never changes who takes the next step. Each party's company, person, tier (PT-1 company authority, PT-2 delegated capacity, PT-3 assigned service scope), purpose, scope and validity are one tap away. Withheld fields are redacted, not removed, and every field says why.
- **See what each step changed.** The stage you just completed shows its new audit event (number, who, in which capacity, short fingerprint) and what changed for the party you are viewing, for example "The Factoring partner can now see the shipper, forwarder, agreement, payment terms, customer rate, proof of delivery and invoice." Those fields are briefly highlighted in the record.
- **Check the proof.** At the end of the stages: verify the SHA-256 chain, tamper with event 1 in this browser and watch verification catch it, or start again. Below the record, "Proof: the audit trail" lists every event and "Reference: who sees what, who does what" prints the whole permission policy as a matrix.

### Screens

- **1440 px, first load:** the headline "One shipment, five companies." with the route and the five companies beside it. Below, the stage list on the left with "Pickup in Rotterdam" open and a violet "Carrier driver: Confirm pickup" button; on the right the See it as tabs, "Viewing as the Shipper: 21 of 23 fields visible." and the record with two redacted rows.
- **1440 px, after invoicing while viewing as the Factoring partner:** "Invoice raised" ticked with its event panel and the sentence about what opened; the record on the right shows seven rows highlighted, the rest still redacted; "Invoice financed" is current.
- **375 px:** the tabs sit under the intro and scroll sideways inside their own row; the stage list follows as the page itself; the record, the audit trail and the matrix come after. No sideways page scroll.

## Run it

Needs Node 20 or later.

```bash
npm install
npm run dev          # http://localhost:4630
npm run build        # static export to out/
npm start            # serves out/ on port 4630
```

## How it works

Short version below; [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the detail.

- **Permission policy** (`src/domain/policy.ts`). One object declares, for every field, audit event type and action, what each capacity may do and a plain-English reason. Some grants depend on state: the factoring partner's scope opens only once the invoice is finalised. The record, the stage list, the matrix and the tests all read this object, so there are no scattered permission checks.
- **State machine** (`src/domain/machine.ts`). Pure transitions with named preconditions. The shipment is not one status: movement, customs, acceptance, receivable and dispute are separate, so a dispute can coexist with an accepted delivery, and a settlement hold is derived from an open dispute. `eligibility.ts` combines policy (who) and machine (when) into one answer with a reason.
- **Hash chain** (`src/domain/chain.ts`). Each event's fingerprint is `SHA-256(previous fingerprint + canonical JSON of the event)`, computed with Web Crypto. `verifyChain` recomputes every fingerprint and reports the first event that no longer matches. It is illustrative: it runs in the browser and is not anchored anywhere.

## Quality

| Check              | Command                | What it covers                                                                                                                                 |
| ------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Format             | `npm run format:check` | Prettier                                                                                                                                       |
| Lint               | `npm run lint`         | ESLint with the Next.js config and typescript-eslint, no warnings allowed                                                                      |
| Types              | `npm run typecheck`    | TypeScript strict, `noUncheckedIndexedAccess`                                                                                                  |
| Unit and DOM tests | `npm test`             | Vitest and Testing Library, 99 tests                                                                                                           |
| Coverage           | `npm run coverage`     | V8 coverage, 98% of lines, domain 100%                                                                                                         |
| Build              | `npm run build`        | Next.js static export                                                                                                                          |
| End to end         | `npm run test:e2e`     | Playwright against the built site at 1440 px and on a phone viewport (run `npm run build` first; `PW_CHANNEL=chrome` uses an installed Chrome) |

GitHub Actions runs all of these on every push and pull request; the end-to-end suite is a separate job.

### Tests

- `policy.test.ts`: a reason for every field, event type and capacity; who sees which field (the shipper never sees the subcontract rate, the driver sees no commercial terms, customs sees tariff data only, the factoring scope opens on invoice); the exact capacity for each action.
- `machine.test.ts`: the happy path to a financed receivable, no mutation, rejected transitions, the customs hold blocking the POD, delay notes moving the ETA, the 30-day due date, a dispute after acceptance with a settlement hold, E1 or E2 evidence needed to resolve, and next actions per capacity.
- `chain.test.ts`: SHA-256 matches Node's, links and genesis, determinism, and a tampered, forged or removed event breaking the chain.
- `stages.test.ts`: the stage list opens on pickup by the driver; every offered step is allowed for the capacity its button names; one-line results; the delay note as a side step; invoice and dispute as two equal choices; the dispute branch placed after acceptance or after invoicing; one evidence item per tier; E1 or E2 needed to resolve; later stages held while the dispute is open.
- `changes.test.ts`: what one step changes for one party, such as the factoring scope opening on invoice, values that change, and nothing changing at all.
- Component tests: the intro, the stage list (buttons, waiting stages, branch, hold, evidence, focus after a step), the See it as tabs (roles, roving tabindex, arrow keys, Home and End), step feedback per viewer, field highlights, redaction and reasons, the matrix against the policy, the audit trail filters, the proof check, and whole-flow Workspace tests.
- `e2e/shared-record.spec.ts`: the plain intro, the main path from the stage list, See it as Factoring partner before and after the invoice, the dispute branch, verify and tamper, the tabs by keyboard, no sideways scroll and a clean console, at 1440 px and on Pixel 7.

## Deploy

`vercel.json` sends `X-Robots-Tag: noindex` on every path and the page carries a robots `noindex` meta tag. Deploy the folder as a Next.js project; the build is a static export. The live copy runs on Vercel at https://trustedtrucks-shared-record-concept.vercel.app.
