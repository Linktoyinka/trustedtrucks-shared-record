import { describe, expect, it } from 'vitest';
import { changesFor, describeChanges, highlighted, listOf } from './changes';
import type { Command } from './machine';
import { transition } from './machine';
import type { RoleId } from './roles';
import type { ShipmentState } from './state';
import { INITIAL_STATE } from './state';

function run(steps: [RoleId, Command][], from: ShipmentState = INITIAL_STATE): ShipmentState {
  return steps.reduce((s, [actor, cmd]) => {
    const t = transition(s, cmd, actor);
    if (!t.ok) throw new Error(t.message);
    return t.state;
  }, from);
}

const ACCEPTED = run([
  ['driver', { type: 'confirmPickup' }],
  ['driver', { type: 'reportArrival' }],
  ['customs', { type: 'clearCustomsHold' }],
  ['driver', { type: 'uploadPod' }],
  ['shipper', { type: 'acceptDelivery' }],
]);
const INVOICED = run([['dispatcher', { type: 'raiseInvoice' }]], ACCEPTED);

describe('changesFor', () => {
  it('opens the factoring scope when the invoice is raised', () => {
    const c = changesFor('factor', ACCEPTED, INVOICED);
    expect(c.opened).toEqual([
      'shipper',
      'forwarder',
      'agreement',
      'paymentTerms',
      'customerRate',
      'pod',
      'invoice',
    ]);
    expect(c.updated).toEqual([]);
    expect(describeChanges('factor', c)).toBe(
      'The Factoring partner can now see the shipper, forwarder, agreement, payment terms, customer rate, proof of delivery and invoice.',
    );
  });

  it('reports visible values that changed or arrived', () => {
    const c = changesFor('shipper', ACCEPTED, INVOICED);
    expect(c).toEqual({ opened: [], closed: [], updated: ['invoice'] });
    expect(describeChanges('shipper', c)).toBe('Changed for the Shipper: invoice.');

    const pickup = changesFor(
      'driver',
      INITIAL_STATE,
      run([['driver', { type: 'confirmPickup' }]]),
    );
    expect(describeChanges('driver', pickup)).toBe(
      'Changed for the Carrier driver: CMR consignment note.',
    );
  });

  it('says so when nothing changes for the viewer', () => {
    const c = changesFor('customs', ACCEPTED, INVOICED);
    expect(highlighted(c)).toEqual([]);
    expect(describeChanges('customs', c)).toBe(
      'Nothing changes in what the Customs broker sees on the record.',
    );
  });

  it('reports fields that close, the other way round', () => {
    const c = changesFor('factor', INVOICED, ACCEPTED);
    expect(c.closed).toHaveLength(7);
    expect(
      describeChanges('factor', { opened: ['pod'], closed: ['invoice'], updated: ['eta'] }),
    ).toBe(
      'The Factoring partner can now see the proof of delivery. The Factoring partner can no longer see the invoice. Also changed: estimated arrival.',
    );
    expect(highlighted({ opened: ['pod'], closed: [], updated: ['eta'] })).toEqual(['pod', 'eta']);
  });

  it('joins lists in plain English', () => {
    expect(listOf([])).toBe('');
    expect(listOf(['a'])).toBe('a');
    expect(listOf(['a', 'b'])).toBe('a and b');
    expect(listOf(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
