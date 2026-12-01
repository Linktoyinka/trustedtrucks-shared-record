import { addMinutes, formatDate, formatShort, later } from '@/lib/time';
import type { ConditionId } from './conditions';
import { CONDITIONS, unmet } from './conditions';
import type { ActionId } from './policy';
import type { RoleId } from './roles';
import { SHIPMENT, advanceCents, euro } from './shipment';
import type { EvidenceTier, ShipmentState } from './state';

/**
 * The shipment state machine. It knows when an action may happen and what
 * it changes. Who may perform it is the policy's concern (policy.ts); the
 * two meet in eligibility.ts.
 */

export type Command =
  | { type: 'confirmPickup' }
  | { type: 'addDelayNote'; minutes: number; note: string }
  | { type: 'reportArrival' }
  | { type: 'clearCustomsHold' }
  | { type: 'uploadPod' }
  | { type: 'acceptDelivery' }
  | { type: 'raiseInvoice' }
  | { type: 'financeInvoice' }
  | { type: 'raiseDispute'; reason: string }
  | { type: 'addEvidence'; title: string; tier: EvidenceTier }
  | { type: 'resolveDispute' };

/** Preconditions per action. All must hold. */
export const REQUIRES: Record<ActionId, readonly ConditionId[]> = {
  confirmPickup: ['awaitingPickup'],
  addDelayNote: ['inTransit'],
  reportArrival: ['inTransit'],
  clearCustomsHold: ['customsHold'],
  uploadPod: ['arrived', 'customsReleased'],
  acceptDelivery: ['podUploaded', 'acceptancePending'],
  raiseInvoice: ['deliveryAccepted', 'notInvoiced'],
  financeInvoice: ['invoiceFinalised', 'notFinanced', 'noSettlementHold'],
  raiseDispute: ['deliveryAccepted', 'noDispute'],
  addEvidence: ['disputeOpen'],
  resolveDispute: ['disputeOpen', 'corroboratingEvidence'],
};

export const EVENT_TYPES = [
  'movement',
  'customs',
  'document',
  'decision',
  'finance',
  'dispute',
  'note',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  movement: 'Movement',
  customs: 'Customs',
  document: 'Documents',
  decision: 'Decisions',
  finance: 'Finance',
  dispute: 'Dispute and evidence',
  note: 'Notes',
};

export const EVENT_TYPE_OF: Record<ActionId, EventType> = {
  confirmPickup: 'movement',
  addDelayNote: 'note',
  reportArrival: 'movement',
  clearCustomsHold: 'customs',
  uploadPod: 'document',
  acceptDelivery: 'decision',
  raiseInvoice: 'finance',
  financeInvoice: 'finance',
  raiseDispute: 'dispute',
  addEvidence: 'dispute',
  resolveDispute: 'dispute',
};

/** Minutes the scenario clock moves before each action happens. */
const ELAPSED: Record<ActionId, number> = {
  confirmPickup: 12,
  addDelayNote: 95,
  reportArrival: 0,
  clearCustomsHold: 48,
  uploadPod: 26,
  acceptDelivery: 70,
  raiseInvoice: 1_015,
  financeInvoice: 190,
  raiseDispute: 240,
  addEvidence: 35,
  resolveDispute: 300,
};

const PAYMENT_DAYS = 30;

export type Transition =
  | { ok: true; state: ShipmentState; summary: string; type: EventType }
  | { ok: false; unmet: ConditionId[]; message: string };

export function blockedBy(action: ActionId, s: ShipmentState): ConditionId[] {
  return unmet(REQUIRES[action], s);
}

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function describeUnmet(ids: readonly ConditionId[]): string {
  return `Waiting for: ${ids.map((id) => lowerFirst(CONDITIONS[id].label)).join('; ')}.`;
}

/**
 * Applies a command. Pure: returns a new state, never mutates. Rejects a
 * command whose preconditions do not hold, so an invalid transition cannot
 * reach the record whatever the caller does.
 */
export function transition(s: ShipmentState, cmd: Command, actor: RoleId): Transition {
  const missing = blockedBy(cmd.type, s);
  if (missing.length > 0) return { ok: false, unmet: missing, message: describeUnmet(missing) };

  const at = addMinutes(s.clock, ELAPSED[cmd.type]);
  const type = EVENT_TYPE_OF[cmd.type];
  const next = (patch: Partial<ShipmentState>, summary: string): Transition => ({
    ok: true,
    state: { ...s, clock: at, ...patch },
    summary,
    type,
  });

  switch (cmd.type) {
    case 'confirmPickup':
      return next(
        { movement: 'inTransit', collectedAt: at },
        'Pickup confirmed at ECT Delta, Maasvlakte. CMR signed, seal NL 0418827 intact.',
      );

    case 'addDelayNote': {
      const minutes = Math.max(5, Math.min(600, Math.round(cmd.minutes)));
      const note = cmd.note.trim() || 'No reason given';
      const eta = addMinutes(s.eta, minutes);
      return next(
        { eta, delays: [...s.delays, { minutes, note, by: actor, at }] },
        `Delay noted, +${minutes} min: ${note}. Revised arrival ${formatShort(eta)}.`,
      );
    }

    case 'reportArrival': {
      const arrivedAt = later(at, s.eta);
      return {
        ok: true,
        type,
        state: { ...s, clock: arrivedAt, eta: arrivedAt, movement: 'arrived', customs: 'hold' },
        summary:
          'Arrived at the consignee, Berlin-Spandau. Goods presented under T1; customs placed a documentary-check hold.',
      };
    }

    case 'clearCustomsHold':
      return next(
        { customs: 'released' },
        `Customs hold cleared. T1 ${SHIPMENT.mrn} discharged and import declaration accepted.`,
      );

    case 'uploadPod':
      return next(
        { movement: 'delivered', pod: { ...SHIPMENT.podFile, at } },
        `Signed proof of delivery uploaded: ${SHIPMENT.podFile.name}, 24 of 24 pallets, no remarks.`,
      );

    case 'acceptDelivery':
      return next(
        { acceptance: 'accepted', acceptedAt: at },
        `Delivery accepted under agreement ${SHIPMENT.agreement}.`,
      );

    case 'raiseInvoice': {
      const due = addMinutes(s.acceptedAt ?? at, PAYMENT_DAYS * 24 * 60);
      return next(
        { receivable: 'invoiced', invoiceDue: due },
        `Invoice ${SHIPMENT.invoiceNumber} finalised for ${SHIPMENT.invoiceAmount}, reverse charge, due ${formatDate(due)}.`,
      );
    }

    case 'financeInvoice':
      return next(
        { receivable: 'financed' },
        `Receivable ${SHIPMENT.invoiceNumber} financed: ${euro(advanceCents())} advanced (90%). Assignment notified to the debtor.`,
      );

    case 'raiseDispute': {
      const reason = cmd.reason.trim() || 'No reason given';
      return next(
        { dispute: 'open', disputeReason: reason },
        `Dispute raised after acceptance: ${reason}. Settlement hold applied; acceptance stays on record.`,
      );
    }

    case 'addEvidence': {
      const title = cmd.title.trim() || 'Untitled evidence';
      const id = `EV-${String(s.evidence.length + 1).padStart(2, '0')}`;
      return next(
        { evidence: [...s.evidence, { id, title, tier: cmd.tier, addedBy: actor, at }] },
        `Evidence ${id} added, tier ${cmd.tier}: ${title}.`,
      );
    }

    case 'resolveDispute':
      return next(
        { dispute: 'resolved' },
        'Dispute resolved on the admitted evidence. Settlement hold lifted; acceptance stands.',
      );
  }
}
