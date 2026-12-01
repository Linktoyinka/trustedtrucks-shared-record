# One shipment, every side

A working concept for TrustedTrucks: one road shipment, TT/00241 from Rotterdam to Berlin, seen from five acting capacities on the same shared record. Switch between the shipper, the forwarder's dispatcher, the carrier's driver, a factoring partner and a customs broker, and the record, the actions and the audit trail change with the capacity.

Live: https://trustedtrucks-shared-record-concept.vercel.app

All data is sample data. Concept by Abdullahi Afolabi. Not affiliated with TrustedTrucks or Konfidio.

## What you can do

- **Act as a capacity.** Each one shows its business profile, tier (PT-1 company authority, PT-2 delegated capacity, PT-3 assigned service scope), purpose, scope and validity.
- **Read the shared record.** Parties, agreement and rate, cargo, route and documents. Fields a capacity may not see are redacted, not removed, and every field says why it is visible or withheld.
- **Act.** Confirm pickup, add a delay note, report arrival, clear the customs hold, upload the POD, accept delivery, raise and finance the invoice, raise a dispute, add evidence and resolve it. Actions you cannot take name the capacity that can, and why.
- **Check the matrix.** Every field and action against every capacity, generated from the same policy.
- **Audit and verify.** Every action appends an event with a SHA-256 fingerprint chained to the one before. Verify the chain, then edit an old event in the browser and watch verification catch it.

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

- **Permission policy** (`src/domain/policy.ts`). One object declares, for every field, audit event type and action, what each capacity may do and a plain-English reason. Some grants depend on state: the factoring partner's scope opens only once the invoice is finalised. The record, the action panel, the matrix and the tests all read this object, so there are no scattered permission checks.
- **State machine** (`src/domain/machine.ts`). Pure transitions with named preconditions. The shipment is not one status: movement, customs, acceptance, receivable and dispute are separate, so a dispute can coexist with an accepted delivery, and a settlement hold is derived from an open dispute. `eligibility.ts` combines policy (who) and machine (when) into one answer with a reason.
- **Hash chain** (`src/domain/chain.ts`). Each event's fingerprint is `SHA-256(previous fingerprint + canonical JSON of the event)`, computed with Web Crypto. `verifyChain` recomputes every fingerprint and reports the first event that no longer matches. It is illustrative: it runs in the browser and is not anchored anywhere.

## Quality

| Check              | Command                | What it covers                                                                                                                                 |
| ------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Format             | `npm run format:check` | Prettier                                                                                                                                       |
| Lint               | `npm run lint`         | ESLint with the Next.js config and typescript-eslint, no warnings allowed                                                                      |
| Types              | `npm run typecheck`    | TypeScript strict, `noUncheckedIndexedAccess`                                                                                                  |
| Unit and DOM tests | `npm test`             | Vitest and Testing Library, 66 tests                                                                                                           |
| Coverage           | `npm run coverage`     | V8 coverage, about 95% of lines                                                                                                                |
| Build              | `npm run build`        | Next.js static export                                                                                                                          |
| End to end         | `npm run test:e2e`     | Playwright against the built site at 1440 px and on a phone viewport (run `npm run build` first; `PW_CHANNEL=chrome` uses an installed Chrome) |

GitHub Actions runs all of these on every push and pull request; the end-to-end suite is a separate job.

### Tests

- `policy.test.ts`: a reason for every field, event type and capacity; who sees which field (the shipper never sees the subcontract rate, the driver sees no commercial terms, customs sees tariff data only, the factoring scope opens on invoice); the exact capacity for each action.
- `machine.test.ts`: the happy path to a financed receivable, no mutation, rejected transitions, the customs hold blocking the POD, delay notes moving the ETA, the 30-day due date, a dispute after acceptance with a settlement hold, E1 or E2 evidence needed to resolve, and next actions per capacity.
- `chain.test.ts`: SHA-256 matches Node's, links and genesis, determinism, and a tampered, forged or removed event breaking the chain.
- Component tests: the role switcher, redaction and reasons, the matrix against the policy, the audit timeline filters and verification, case state and next actions, and a switch-then-act flow.
- `e2e/shared-record.spec.ts`: switch capacity, see a redaction, act, find the event in the audit trail, verify the chain and catch an edit.

## Deploy

`vercel.json` sends `X-Robots-Tag: noindex` on every path and the page carries a robots `noindex` meta tag. Deploy the folder as a Next.js project; the build is a static export. The live copy runs on Vercel at https://trustedtrucks-shared-record-concept.vercel.app.
