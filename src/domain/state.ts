import type { RoleId } from './roles';

/**
 * The shipment is not one status flag. Movement, customs, acceptance,
 * receivable and dispute each keep their own state, and a dispute can
 * coexist with an accepted delivery.
 */
export type Movement = 'confirmed' | 'inTransit' | 'arrived' | 'delivered';
export type CustomsStatus = 'inTransit' | 'hold' | 'released';
export type Acceptance = 'pending' | 'accepted';
export type Receivable = 'none' | 'invoiced' | 'financed';
export type DisputeStatus = 'none' | 'open' | 'resolved';

/** E0 declared by a party, E1 corroborated by a document, E2 independently attested. */
export type EvidenceTier = 'E0' | 'E1' | 'E2';

export const EVIDENCE_TIERS: Record<EvidenceTier, string> = {
  E0: 'Declared by a party',
  E1: 'Corroborated by a document',
  E2: 'Independently attested',
};

export interface Evidence {
  id: string;
  title: string;
  tier: EvidenceTier;
  addedBy: RoleId;
  at: string;
}

export interface DelayNote {
  minutes: number;
  note: string;
  by: RoleId;
  at: string;
}

export interface StoredDocument {
  name: string;
  size: string;
  at: string;
}

export interface ShipmentState {
  movement: Movement;
  customs: CustomsStatus;
  acceptance: Acceptance;
  receivable: Receivable;
  dispute: DisputeStatus;
  /** The scenario clock, ISO with +01:00 offset. */
  clock: string;
  eta: string;
  delays: DelayNote[];
  evidence: Evidence[];
  pod: StoredDocument | null;
  collectedAt: string | null;
  acceptedAt: string | null;
  invoiceDue: string | null;
  disputeReason: string | null;
}

export const INITIAL_STATE: ShipmentState = {
  movement: 'confirmed',
  customs: 'inTransit',
  acceptance: 'pending',
  receivable: 'none',
  dispute: 'none',
  clock: '2026-12-02T06:40:00+01:00',
  eta: '2026-12-02T16:05:00+01:00',
  delays: [],
  evidence: [],
  pod: null,
  collectedAt: null,
  acceptedAt: null,
  invoiceDue: null,
  disputeReason: null,
};

/** A settlement hold is derived from an open dispute, never set by hand. */
export const settlementHold = (s: ShipmentState): boolean => s.dispute === 'open';
