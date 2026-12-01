import { describe, expect, it } from 'vitest';
import { eligibility } from './eligibility';
import type { Command } from './machine';
import { transition } from './machine';
import type { ActionId } from './policy';
import { ACTION_IDS } from './policy';
import type { RoleId } from './roles';
import type { Choice } from './stages';
import {
  DISPUTE_STAGES,
  EVIDENCE_OPTIONS,
  MAIN_STAGES,
  STAGE_OF,
  complete,
  disputeAfter,
  stages,
} from './stages';
import type { ShipmentState } from './state';
import { INITIAL_STATE } from './state';

interface Run {
  s: ShipmentState;
  history: ActionId[];
}

function apply({ s, history }: Run, cmd: Command, actor: RoleId): Run {
  const t = transition(s, cmd, actor);
  if (!t.ok) throw new Error(`${cmd.type}: ${t.message}`);
  return { s: t.state, history: [...history, cmd.type] };
}

const current = ({ s, history }: Run) => stages(s, history).find((x) => x.status === 'current');

/** Takes a step of the current stage, as the page's buttons do. */
function take(run: Run, pick: (c: Choice) => boolean = (c) => c.emphasis !== 'optional'): Run {
  const choice = current(run)?.choices.find(pick);
  if (!choice) throw new Error('No such step');
  return apply(run, choice.command, choice.actor);
}

const START: Run = { s: INITIAL_STATE, history: [] };
const times = (run: Run, n: number) => Array.from({ length: n }).reduce<Run>((r) => take(r), run);
const ACCEPTED = times(START, 5);
const byLabel = (label: string) => (c: Choice) => c.label === label;

describe('stages on the main path', () => {
  it('opens on pickup by the driver, with every later stage waiting', () => {
    const list = stages(INITIAL_STATE);
    expect(list.map((x) => x.id)).toEqual([...MAIN_STAGES]);
    expect(list[0]).toMatchObject({ id: 'pickup', status: 'current', who: ['driver'] });
    expect(list[0]!.choices[0]).toMatchObject({ actor: 'driver', label: 'Confirm pickup' });
    expect(list.slice(1).every((x) => x.status === 'upcoming' && x.choices.length === 0)).toBe(
      true,
    );
    expect(list[1]!.waitingFor).toBe('Waiting for the pickup.');
    expect(list[6]).toMatchObject({ who: ['factor'], waitingFor: 'Waiting for the invoice.' });
  });

  it('offers only steps the named capacity is allowed to take at that moment', () => {
    let run = START;
    while (!complete(run.s)) {
      for (const c of current(run)!.choices) {
        expect(eligibility(c.actor, c.command.type, run.s)).toEqual({ status: 'allowed' });
      }
      run = take(run, (c) => c.command.type !== 'raiseDispute' && c.emphasis !== 'optional');
    }
    expect(run.history).toEqual([
      'confirmPickup',
      'reportArrival',
      'clearCustomsHold',
      'uploadPod',
      'acceptDelivery',
      'raiseInvoice',
      'financeInvoice',
    ]);
    expect(current(run)).toBeUndefined();
  });

  it('collapses done stages to a one-line result', () => {
    const run = times(ACCEPTED, 2);
    const results = Object.fromEntries(stages(run.s, run.history).map((x) => [x.id, x.result]));
    expect(results).toEqual({
      pickup: 'Collected 2 Dec, 06:52. CMR signed, seal NL 0418827 intact.',
      transit: 'Arrived 2 Dec, 16:05. Customs placed a hold.',
      customs: 'Hold cleared. Transit discharged and import declaration accepted.',
      pod: 'POD_TT00241_signed.pdf, 24 of 24 pallets, no remarks.',
      acceptance: 'Accepted 2 Dec, 18:29 under agreement AG-2026-1187.',
      invoice: 'INV-SW-26-3318, €1,486.20, due 1 Jan 2027.',
      finance: '€1,337.58 advanced, 90% of €1,486.20.',
    });
  });

  it('keeps the delay note as a side step that does not move the stage on', () => {
    const inTransit = take(START);
    const note = current(inTransit)!.choices.find((c) => c.emphasis === 'optional')!;
    expect(note).toMatchObject({
      actor: 'dispatcher',
      label: 'Add a delay note',
      lead: 'Optional, before arrival',
    });

    const noted = apply(inTransit, note.command, note.actor);
    expect(current(noted)!.id).toBe('transit');
    expect(stages(take(noted).s)[1]!.result).toBe(
      'Arrived 2 Dec, 16:50, 45 min later than planned. Customs placed a hold.',
    );
  });

  it('maps every action to the stage that shows its result', () => {
    expect(Object.keys(STAGE_OF).sort()).toEqual([...ACTION_IDS].sort());
  });
});

describe('the dispute branch', () => {
  it('offers invoice and dispute as two equal choices once delivery is accepted', () => {
    const stage = current(ACCEPTED)!;
    expect(stage.id).toBe('invoice');
    expect(stage.choices.map((c) => [c.emphasis, c.actor, c.label])).toEqual([
      ['branch', 'dispatcher', 'Raise invoice'],
      ['branch', 'shipper', 'Raise a dispute'],
    ]);
  });

  it('inserts the dispute stages after acceptance and holds the later stages', () => {
    const disputed = take(ACCEPTED, byLabel('Raise a dispute'));
    const list = stages(disputed.s, disputed.history);
    expect(list.map((x) => x.id)).toEqual([
      ...MAIN_STAGES.slice(0, 5),
      ...DISPUTE_STAGES,
      'invoice',
      'finance',
    ]);
    expect(list[5]!.result).toBe(
      'Two pallets with crushed corners; wear layer damaged on about 38 m². Settlement hold on; the acceptance stays on record.',
    );
    expect(list[4]!.status).toBe('done');
    expect(list[6]).toMatchObject({ status: 'current', who: ['shipper', 'dispatcher', 'driver'] });
    expect(list[7]!.waitingFor).toMatch(/A statement alone \(E0\) cannot settle it/);
    expect(list[8]!.waitingFor).toBe('Waiting for the dispute to be resolved.');
    expect(list[9]!.waitingFor).toBe(
      'Blocked: financing cannot start while the settlement hold is on.',
    );
    expect(complete(disputed.s)).toBe(false);
  });

  it('offers one evidence item per tier and needs E1 or E2 before resolving', () => {
    const disputed = take(ACCEPTED, byLabel('Raise a dispute'));
    const offered = current(disputed)!.choices;
    expect(offered.map((c) => [c.actor, c.command])).toEqual(
      EVIDENCE_OPTIONS.map((o) => [o.actor, { type: 'addEvidence', title: o.title, tier: o.tier }]),
    );

    const statement = take(disputed, byLabel('Add a statement'));
    expect(current(statement)!.id).toBe('evidence');
    expect(current(statement)!.choices).toHaveLength(2);

    const photos = take(statement, byLabel('Add the consignee’s photos'));
    expect(stages(photos.s, photos.history)[6]!.result).toBe(
      'EV-01 E0, a party’s own word; EV-02 E1, backed by a document.',
    );
    expect(current(photos)).toMatchObject({ id: 'disputeResolved', who: ['shipper'] });

    const resolved = take(photos);
    expect(stages(resolved.s, resolved.history)[7]!.result).toBe(
      'Resolved on the evidence. Settlement hold lifted; the acceptance stands.',
    );
    expect(current(resolved)!.choices.map((c) => c.label)).toEqual(['Raise invoice']);
    expect(current(resolved)!.choices[0]!.emphasis).toBe('primary');

    const financed = times(resolved, 2);
    expect(complete(financed.s)).toBe(true);
    expect(stages(financed.s, financed.history).every((x) => x.status === 'done')).toBe(true);
  });

  it('can still be raised after invoicing, and then blocks financing in place', () => {
    const invoiced = take(ACCEPTED, byLabel('Raise invoice'));
    const finance = current(invoiced)!;
    const late = finance.choices.find((c) => c.emphasis === 'optional')!;
    expect(late).toMatchObject({ label: 'Raise a dispute', lead: 'Or, before financing' });

    const disputed = apply(invoiced, late.command, late.actor);
    expect(disputeAfter(disputed.s, disputed.history)).toBe('invoice');
    const ids = stages(disputed.s, disputed.history).map((x) => x.id);
    expect(ids.slice(5)).toEqual(['invoice', ...DISPUTE_STAGES, 'finance']);
    expect(eligibility('factor', 'financeInvoice', disputed.s).status).toBe('notYet');
  });

  it('places the branch from the state when the steps taken are not known', () => {
    const disputed = take(ACCEPTED, byLabel('Raise a dispute'));
    expect(disputeAfter(disputed.s, [])).toBe('acceptance');
    expect(disputeAfter({ ...disputed.s, receivable: 'invoiced' }, [])).toBe('invoice');
    expect(disputeAfter({ ...disputed.s, receivable: 'financed' }, [])).toBe('finance');
    expect(stages({ ...disputed.s, receivable: 'financed' }).at(-1)!.id).toBe('disputeResolved');
  });
});
