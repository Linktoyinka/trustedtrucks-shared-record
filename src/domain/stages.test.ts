import { describe, expect, it } from 'vitest';
import { eligibility } from './eligibility';
import { transition } from './machine';
import { ACTION_IDS } from './policy';
import { STAGE_IDS, STAGE_OF, complete, stages } from './stages';
import type { ShipmentState } from './state';
import { INITIAL_STATE } from './state';

/** Takes the primary step of the current stage, as the page's main button does. */
function advance(s: ShipmentState): ShipmentState {
  const current = stages(s).find((x) => x.status === 'current');
  const choice = current?.choices.find((c) => c.emphasis === 'primary');
  if (!choice) throw new Error('No current stage');
  const t = transition(s, choice.command, choice.actor);
  if (!t.ok) throw new Error(t.message);
  return t.state;
}

describe('stages', () => {
  it('opens on pickup by the driver, with every later stage waiting', () => {
    const list = stages(INITIAL_STATE);
    expect(list.map((x) => x.id)).toEqual([...STAGE_IDS]);
    expect(list[0]).toMatchObject({ id: 'pickup', status: 'current', who: ['driver'] });
    expect(list[0]!.choices[0]).toMatchObject({ actor: 'driver', label: 'Confirm pickup' });
    expect(list.slice(1).every((x) => x.status === 'upcoming' && x.choices.length === 0)).toBe(
      true,
    );
    expect(list[1]!.waitingFor).toBe('Waiting for the pickup.');
    expect(list[6]).toMatchObject({ who: ['factor'], waitingFor: 'Waiting for the invoice.' });
  });

  it('offers only steps the named capacity is allowed to take at that moment', () => {
    let s = INITIAL_STATE;
    for (let i = 0; i < STAGE_IDS.length; i++) {
      const current = stages(s).find((x) => x.status === 'current')!;
      for (const c of current.choices) {
        expect(eligibility(c.actor, c.command.type, s)).toEqual({ status: 'allowed' });
      }
      s = advance(s);
    }
    expect(complete(s)).toBe(true);
  });

  it('collapses done stages to a one-line result', () => {
    let s = INITIAL_STATE;
    for (let i = 0; i < STAGE_IDS.length; i++) s = advance(s);
    const results = Object.fromEntries(stages(s).map((x) => [x.id, x.result]));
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
    const inTransit = advance(INITIAL_STATE);
    const transit = stages(inTransit)[1]!;
    const note = transit.choices.find((c) => c.emphasis === 'optional')!;
    expect(note).toMatchObject({ actor: 'dispatcher', label: 'Add a delay note' });

    const t = transition(inTransit, note.command, note.actor);
    if (!t.ok) throw new Error(t.message);
    expect(stages(t.state)[1]!.status).toBe('current');
    expect(stages(advance(t.state))[1]!.result).toBe(
      'Arrived 2 Dec, 16:50, 45 min later than planned. Customs placed a hold.',
    );
  });

  it('maps every stage step back to its stage', () => {
    const mapped = ACTION_IDS.filter((a) => STAGE_OF[a]);
    expect(mapped).toEqual(
      expect.arrayContaining([
        'confirmPickup',
        'addDelayNote',
        'reportArrival',
        'clearCustomsHold',
        'uploadPod',
        'acceptDelivery',
        'raiseInvoice',
        'financeInvoice',
      ]),
    );
  });
});
