import { describe, expect, it } from 'vitest';
import { ACTION_IDS, ACTIONS, FIELD_IDS, FIELDS, mayPerform, visibility } from './policy';
import { ROLE_IDS } from './roles';
import type { ShipmentState } from './state';
import { INITIAL_STATE } from './state';

const invoiced: ShipmentState = { ...INITIAL_STATE, receivable: 'invoiced' };

describe('field visibility', () => {
  it('declares a rule with a reason for every field and every acting capacity', () => {
    for (const field of FIELD_IDS) {
      for (const role of ROLE_IDS) {
        const v = visibility(field, role, INITIAL_STATE);
        expect(v.reason.length, `${field} / ${role}`).toBeGreaterThan(10);
      }
    }
  });

  it('keeps the subcontract rate from the shipper but shows it to the dispatcher', () => {
    expect(visibility('subcontractRate', 'shipper', INITIAL_STATE).visible).toBe(false);
    expect(visibility('subcontractRate', 'shipper', INITIAL_STATE).reason).toMatch(/not a party/);
    expect(visibility('subcontractRate', 'dispatcher', INITIAL_STATE).visible).toBe(true);
  });

  it('shows the driver what is needed to carry the goods and no commercial terms', () => {
    const seen = FIELD_IDS.filter((f) => visibility(f, 'driver', INITIAL_STATE).visible);
    expect(seen).toEqual(
      expect.arrayContaining(['goods', 'seal', 'collection', 'delivery', 'cmr', 'pod']),
    );
    for (const f of ['customerRate', 'subcontractRate', 'invoice', 'customsValue'] as const) {
      expect(visibility(f, 'driver', INITIAL_STATE).visible, f).toBe(false);
    }
  });

  it('keeps the driver’s personal contact from the shipper and from customs', () => {
    expect(visibility('driverContact', 'shipper', INITIAL_STATE).visible).toBe(false);
    expect(visibility('driverContact', 'customs', INITIAL_STATE).visible).toBe(false);
    expect(visibility('driverContact', 'driver', INITIAL_STATE).visible).toBe(true);
  });

  it('gives the customs broker tariff data but no rates or invoice', () => {
    expect(visibility('hsCode', 'customs', INITIAL_STATE).visible).toBe(true);
    expect(visibility('customsValue', 'customs', INITIAL_STATE).visible).toBe(true);
    expect(visibility('customerRate', 'customs', INITIAL_STATE).visible).toBe(false);
    expect(visibility('invoice', 'customs', INITIAL_STATE).visible).toBe(false);
  });

  it('opens the factoring scope only once the invoice is finalised', () => {
    const before = FIELD_IDS.filter((f) => visibility(f, 'factor', INITIAL_STATE).visible);
    expect(before).toEqual([]);

    const after = FIELD_IDS.filter((f) => visibility(f, 'factor', invoiced).visible);
    expect(after.sort()).toEqual(
      [
        'agreement',
        'customerRate',
        'forwarder',
        'invoice',
        'paymentTerms',
        'pod',
        'shipper',
      ].sort(),
    );

    const pending = visibility('invoice', 'factor', INITIAL_STATE);
    expect(pending.conditional).toBe('invoiceFinalised');
    expect(pending.reason).toMatch(/opens when the invoice is finalised/);
  });

  it('never lets the factoring scope reach the goods, route or driver', () => {
    for (const f of ['goods', 'customsValue', 'vehicle', 'driverContact', 'eta'] as const) {
      expect(visibility(f, 'factor', invoiced).visible, f).toBe(false);
    }
  });

  it('assigns every field to a known group', () => {
    for (const field of FIELD_IDS) {
      expect(['parties', 'agreement', 'cargo', 'route', 'documents']).toContain(
        FIELDS[field].group,
      );
    }
  });
});

describe('action authority', () => {
  it('names at least one acting capacity and a reason for every action', () => {
    for (const action of ACTION_IDS) {
      expect(ACTIONS[action].actors.length, action).toBeGreaterThan(0);
      expect(ACTIONS[action].authority.length, action).toBeGreaterThan(10);
    }
  });

  it('gives each action to exactly the capacities that hold the authority', () => {
    const table = Object.fromEntries(
      ACTION_IDS.map((a) => [a, ROLE_IDS.filter((r) => mayPerform(r, a))]),
    );
    expect(table).toEqual({
      confirmPickup: ['driver'],
      addDelayNote: ['dispatcher', 'driver'],
      reportArrival: ['driver'],
      clearCustomsHold: ['customs'],
      uploadPod: ['driver'],
      acceptDelivery: ['shipper'],
      raiseInvoice: ['dispatcher'],
      financeInvoice: ['factor'],
      raiseDispute: ['shipper'],
      addEvidence: ['shipper', 'dispatcher', 'driver'],
      resolveDispute: ['shipper'],
    });
  });

  it('does not let the carrier accept its own delivery', () => {
    expect(mayPerform('driver', 'acceptDelivery')).toBe(false);
    expect(mayPerform('dispatcher', 'acceptDelivery')).toBe(false);
  });
});
