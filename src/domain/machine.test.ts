import { describe, expect, it } from 'vitest';
import { eligibility, nextActions } from './eligibility';
import type { Command } from './machine';
import { REQUIRES, transition } from './machine';
import { fieldValue } from './shipment';
import type { RoleId } from './roles';
import type { ShipmentState } from './state';
import { INITIAL_STATE, settlementHold } from './state';

/** Runs a script of [actor, command] pairs, failing loudly on any rejection. */
function run(steps: [RoleId, Command][], from: ShipmentState = INITIAL_STATE): ShipmentState {
  return steps.reduce((s, [actor, cmd]) => {
    const t = transition(s, cmd, actor);
    if (!t.ok) throw new Error(`${cmd.type} rejected: ${t.message}`);
    return t.state;
  }, from);
}

const TO_ACCEPTED: [RoleId, Command][] = [
  ['driver', { type: 'confirmPickup' }],
  ['driver', { type: 'reportArrival' }],
  ['customs', { type: 'clearCustomsHold' }],
  ['driver', { type: 'uploadPod' }],
  ['shipper', { type: 'acceptDelivery' }],
];

describe('state transitions', () => {
  it('runs the happy path from confirmed order to financed receivable', () => {
    const s = run([
      ...TO_ACCEPTED,
      ['dispatcher', { type: 'raiseInvoice' }],
      ['factor', { type: 'financeInvoice' }],
    ]);
    expect(s).toMatchObject({
      movement: 'delivered',
      customs: 'released',
      acceptance: 'accepted',
      receivable: 'financed',
      dispute: 'none',
    });
    expect(fieldValue('invoice', s)).toContain('financed');
  });

  it('never mutates the state it is given', () => {
    const before = structuredClone(INITIAL_STATE);
    transition(INITIAL_STATE, { type: 'confirmPickup' }, 'driver');
    expect(INITIAL_STATE).toEqual(before);
  });

  it('rejects a transition whose preconditions do not hold', () => {
    const t = transition(INITIAL_STATE, { type: 'acceptDelivery' }, 'shipper');
    expect(t.ok).toBe(false);
    if (!t.ok) {
      expect(t.unmet).toEqual(['podUploaded']);
      expect(t.message).toBe('Waiting for: signed proof of delivery uploaded.');
    }
  });

  it('cannot upload the POD while goods are under a customs hold', () => {
    const arrived = run([
      ['driver', { type: 'confirmPickup' }],
      ['driver', { type: 'reportArrival' }],
    ]);
    expect(arrived.customs).toBe('hold');
    const t = transition(arrived, { type: 'uploadPod' }, 'driver');
    expect(t.ok).toBe(false);
    if (!t.ok) expect(t.unmet).toEqual(['customsReleased']);
  });

  it('moves the clock forward and the ETA by the delay', () => {
    const s = run([
      ['driver', { type: 'confirmPickup' }],
      [
        'dispatcher',
        { type: 'addDelayNote', minutes: 45, note: 'Queue on the A2 at Bad Oeynhausen' },
      ],
    ]);
    expect(s.eta).toBe('2026-12-02T16:50:00+01:00');
    expect(s.delays).toHaveLength(1);
    expect(s.delays[0]?.by).toBe('dispatcher');
    expect(Date.parse(s.clock)).toBeGreaterThan(Date.parse(INITIAL_STATE.clock));
    expect(fieldValue('eta', s)).toContain('+45 min');
  });

  it('sets the invoice due date 30 days after acceptance', () => {
    const s = run([...TO_ACCEPTED, ['dispatcher', { type: 'raiseInvoice' }]]);
    expect(s.acceptedAt).not.toBeNull();
    const days = (Date.parse(s.invoiceDue!) - Date.parse(s.acceptedAt!)) / 86_400_000;
    expect(days).toBe(30);
  });

  it('declares preconditions for every action', () => {
    for (const reqs of Object.values(REQUIRES)) expect(reqs.length).toBeGreaterThan(0);
  });
});

describe('dispute after acceptance', () => {
  const disputed = run([
    ...TO_ACCEPTED,
    ['dispatcher', { type: 'raiseInvoice' }],
    ['shipper', { type: 'raiseDispute', reason: 'Two pallets with crushed corners' }],
  ]);

  it('keeps acceptance while the dispute is open and applies a settlement hold', () => {
    expect(disputed.acceptance).toBe('accepted');
    expect(disputed.dispute).toBe('open');
    expect(settlementHold(disputed)).toBe(true);
  });

  it('blocks financing while the settlement hold is in place', () => {
    const e = eligibility('factor', 'financeInvoice', disputed);
    expect(e).toMatchObject({ status: 'notYet', unmet: ['noSettlementHold'] });
  });

  it('needs E1 or E2 evidence before the dispute can be resolved', () => {
    const declared = run(
      [['driver', { type: 'addEvidence', title: 'Driver statement', tier: 'E0' }]],
      disputed,
    );
    expect(eligibility('shipper', 'resolveDispute', declared).status).toBe('notYet');

    const corroborated = run(
      [['dispatcher', { type: 'addEvidence', title: 'Telematics door log', tier: 'E2' }]],
      declared,
    );
    expect(corroborated.evidence.map((e) => e.id)).toEqual(['EV-01', 'EV-02']);
    expect(eligibility('shipper', 'resolveDispute', corroborated).status).toBe('allowed');

    const resolved = run([['shipper', { type: 'resolveDispute' }]], corroborated);
    expect(settlementHold(resolved)).toBe(false);
    expect(eligibility('factor', 'financeInvoice', resolved).status).toBe('allowed');
  });

  it('allows only one dispute per shipment in this scenario', () => {
    const t = transition(disputed, { type: 'raiseDispute', reason: 'Again' }, 'shipper');
    expect(t.ok).toBe(false);
  });
});

describe('eligibility', () => {
  it('names who can act when the capacity is wrong', () => {
    const e = eligibility('dispatcher', 'confirmPickup', INITIAL_STATE);
    expect(e.status).toBe('notYourCapacity');
    if (e.status === 'notYourCapacity') {
      expect(e.actors).toEqual(['driver']);
      expect(e.message).toMatch(/^Carrier driver \(PT-2\)\./);
    }
  });

  it('checks capacity before state', () => {
    expect(eligibility('factor', 'acceptDelivery', INITIAL_STATE).status).toBe('notYourCapacity');
  });

  it('lists the eligible next actions per capacity as the shipment moves', () => {
    expect(nextActions(INITIAL_STATE)).toEqual({
      shipper: [],
      dispatcher: [],
      driver: ['confirmPickup'],
      factor: [],
      customs: [],
    });
    const moving = run([['driver', { type: 'confirmPickup' }]]);
    expect(nextActions(moving).dispatcher).toEqual(['addDelayNote']);
    expect(nextActions(moving).driver).toEqual(['addDelayNote', 'reportArrival']);
    expect(nextActions(run(TO_ACCEPTED)).shipper).toEqual(['raiseDispute']);
  });
});
