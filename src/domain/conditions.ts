import type { ShipmentState } from './state';

/**
 * Named state conditions. Both the permission policy (conditional field
 * access) and the state machine (action preconditions) refer to these by id,
 * so a reason shown to the user always matches the rule that was applied.
 */
export const CONDITIONS = {
  awaitingPickup: {
    label: 'Transport order confirmed, not yet collected',
    test: (s: ShipmentState) => s.movement === 'confirmed',
  },
  inTransit: {
    label: 'Goods in transit',
    test: (s: ShipmentState) => s.movement === 'inTransit',
  },
  arrived: {
    label: 'Arrived at the consignee',
    test: (s: ShipmentState) => s.movement === 'arrived',
  },
  customsHold: {
    label: 'A customs hold is in place',
    test: (s: ShipmentState) => s.customs === 'hold',
  },
  customsReleased: {
    label: 'Goods released by customs',
    test: (s: ShipmentState) => s.customs === 'released',
  },
  podUploaded: {
    label: 'Signed proof of delivery uploaded',
    test: (s: ShipmentState) => s.pod !== null,
  },
  acceptancePending: {
    label: 'Delivery not yet accepted',
    test: (s: ShipmentState) => s.acceptance === 'pending',
  },
  deliveryAccepted: {
    label: 'Delivery accepted under the agreement',
    test: (s: ShipmentState) => s.acceptance === 'accepted',
  },
  notInvoiced: {
    label: 'No invoice finalised yet',
    test: (s: ShipmentState) => s.receivable === 'none',
  },
  invoiceFinalised: {
    label: 'Invoice finalised',
    test: (s: ShipmentState) => s.receivable !== 'none',
  },
  notFinanced: {
    label: 'Receivable not yet financed',
    test: (s: ShipmentState) => s.receivable !== 'financed',
  },
  noSettlementHold: {
    label: 'No settlement hold',
    test: (s: ShipmentState) => s.dispute !== 'open',
  },
  noDispute: {
    label: 'No dispute raised on this shipment',
    test: (s: ShipmentState) => s.dispute === 'none',
  },
  disputeOpen: {
    label: 'A dispute is open',
    test: (s: ShipmentState) => s.dispute === 'open',
  },
  corroboratingEvidence: {
    label: 'At least one E1 or E2 evidence item',
    test: (s: ShipmentState) => s.evidence.some((e) => e.tier !== 'E0'),
  },
} as const satisfies Record<string, { label: string; test: (s: ShipmentState) => boolean }>;

export type ConditionId = keyof typeof CONDITIONS;

export const holds = (id: ConditionId, s: ShipmentState): boolean => CONDITIONS[id].test(s);

/** Conditions from the list that do not hold, in order. */
export const unmet = (ids: readonly ConditionId[], s: ShipmentState): ConditionId[] =>
  ids.filter((id) => !holds(id, s));
