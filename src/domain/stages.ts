import { formatDate, formatShort } from '@/lib/time';
import { holds } from './conditions';
import type { Command } from './machine';
import type { ActionId } from './policy';
import type { RoleId } from './roles';
import { SHIPMENT, advanceCents, euro } from './shipment';
import type { EvidenceTier, ShipmentState } from './state';

/**
 * The shipment's progress as a list of stages, for the page's main control.
 * A presentation helper only: it reads the state and names, for each stage,
 * the one step that moves it on and the capacity that performs it. Whether
 * that step is allowed is still decided by eligibility() and transition().
 */

export const MAIN_STAGES = [
  'pickup',
  'transit',
  'customs',
  'pod',
  'acceptance',
  'invoice',
  'finance',
] as const;
export const DISPUTE_STAGES = ['disputeRaised', 'evidence', 'disputeResolved'] as const;
export type StageId = (typeof MAIN_STAGES)[number] | (typeof DISPUTE_STAGES)[number];

/** One step a visitor can take from a stage: one action, one acting capacity. */
export interface Choice {
  actor: RoleId;
  command: Command;
  /** Verb phrase for the button, after the capacity: "Confirm pickup". */
  label: string;
  /** One line on what the step does. */
  note: string;
  /**
   * primary: the step that moves the stage on.
   * branch: one of two equal ways forward.
   * optional: a side step, introduced by `lead`.
   */
  emphasis: 'primary' | 'branch' | 'optional';
  lead?: string;
}

export type StageStatus = 'done' | 'current' | 'upcoming';

export interface Stage {
  id: StageId;
  title: string;
  /** What happens at this stage, in plain words. */
  what: string;
  status: StageStatus;
  /** One line on what happened, once done. */
  result: string | null;
  /** For upcoming stages: what it is waiting for. */
  waitingFor: string | null;
  /** The capacities that perform this stage's main step. */
  who: readonly RoleId[];
  choices: Choice[];
}

interface StageDef {
  id: StageId;
  title: string;
  what: string;
  who: readonly RoleId[];
  /** Shown while the stage is upcoming. */
  waits: string;
  done: (s: ShipmentState) => boolean;
  result: (s: ShipmentState) => string;
  /** Steps offered while current. A stage that is only ever shown done has none. */
  choices?: (s: ShipmentState) => Choice[];
}

export const DELAY_NOTE = {
  minutes: 45,
  note: 'Queue on the A2 at Bad Oeynhausen after a lorry breakdown',
} as const;

export const DISPUTE_REASON = 'Two pallets with crushed corners; wear layer damaged on about 38 m²';

/** Plain words for the evidence tiers, shown next to E0, E1 and E2. */
export const TIER_PLAIN: Record<EvidenceTier, string> = {
  E0: 'a party’s own word',
  E1: 'backed by a document',
  E2: 'confirmed independently',
};

/** The evidence on offer in the scenario, one item per contributing capacity. */
export const EVIDENCE_OPTIONS: {
  actor: RoleId;
  title: string;
  tier: EvidenceTier;
  label: string;
  note: string;
}[] = [
  {
    actor: 'driver',
    title: 'Driver statement: loaded by terminal crane, seal intact',
    tier: 'E0',
    label: 'Add a statement',
    note: 'E0, a party’s own word. On its own it cannot settle the dispute.',
  },
  {
    actor: 'shipper',
    title: 'Consignee photos of the two damaged pallets, 6 images',
    tier: 'E1',
    label: 'Add the consignee’s photos',
    note: 'E1, backed by a document: dated photos taken at unloading.',
  },
  {
    actor: 'dispatcher',
    title: 'Telematics door log: container closed from 06:52 until arrival',
    tier: 'E2',
    label: 'Add the telematics door log',
    note: 'E2, confirmed independently: recorded by the truck, not stated by a party.',
  },
];

const totalDelay = (s: ShipmentState) => s.delays.reduce((sum, d) => sum + d.minutes, 0);

const disputeChoice = (emphasis: Choice['emphasis'], lead?: string): Choice => ({
  actor: 'shipper',
  command: { type: 'raiseDispute', reason: DISPUTE_REASON },
  label: 'Raise a dispute',
  note: 'Two pallets arrived damaged. Puts a settlement hold on payment; the acceptance stays on record.',
  emphasis,
  ...(lead ? { lead } : {}),
});

const MAIN: StageDef[] = [
  {
    id: 'pickup',
    title: 'Pickup in Rotterdam',
    what: 'The driver collects the container at ECT Delta, checks the seal and signs the CMR.',
    who: ['driver'],
    waits: 'Ready now.',
    done: (s) => s.movement !== 'confirmed',
    result: (s) =>
      `Collected ${formatShort(s.collectedAt ?? s.clock)}. CMR signed, seal NL 0418827 intact.`,
    choices: () => [
      {
        actor: 'driver',
        command: { type: 'confirmPickup' },
        label: 'Confirm pickup',
        note: 'Only the driver is at the terminal to check the seal.',
        emphasis: 'primary',
      },
    ],
  },
  {
    id: 'transit',
    title: 'Arrival in Berlin',
    what: 'The goods travel 694 km under a T1 transit. At the consignee, customs places a hold for a document check.',
    who: ['driver'],
    waits: 'Waiting for the pickup.',
    done: (s) => s.movement === 'arrived' || s.movement === 'delivered',
    result: (s) => {
      const late = totalDelay(s);
      return `Arrived ${formatShort(s.eta)}${late > 0 ? `, ${late} min later than planned` : ''}. Customs placed a hold.`;
    },
    choices: () => [
      {
        actor: 'driver',
        command: { type: 'reportArrival' },
        label: 'Report arrival',
        note: 'Only the party at the vehicle can say the goods are there.',
        emphasis: 'primary',
      },
      {
        actor: 'dispatcher',
        command: { type: 'addDelayNote', ...DELAY_NOTE },
        label: 'Add a delay note',
        note: `+${DELAY_NOTE.minutes} min, queue on the A2. Moves the arrival time for everyone who can see it.`,
        emphasis: 'optional',
        lead: 'Optional, before arrival',
      },
    ],
  },
  {
    id: 'customs',
    title: 'Customs cleared',
    what: 'The customs broker clears the hold and discharges the transit, so the goods can be unloaded.',
    who: ['customs'],
    waits: 'Waiting for the truck to arrive in Berlin.',
    done: (s) => s.customs === 'released',
    result: () => 'Hold cleared. Transit discharged and import declaration accepted.',
    choices: () => [
      {
        actor: 'customs',
        command: { type: 'clearCustomsHold' },
        label: 'Clear the customs hold',
        note: 'Only the broker’s access covers the customs declaration.',
        emphasis: 'primary',
      },
    ],
  },
  {
    id: 'pod',
    title: 'Proof of delivery uploaded',
    what: 'The driver unloads at Berlin-Spandau and uploads the consignee’s signed proof of delivery.',
    who: ['driver'],
    waits: 'Waiting for customs to clear the goods.',
    done: (s) => s.pod !== null,
    result: () => `${SHIPMENT.podFile.name}, 24 of 24 pallets, no remarks.`,
    choices: () => [
      {
        actor: 'driver',
        command: { type: 'uploadPod' },
        label: 'Upload the POD',
        note: 'The driver collects the consignee’s signature at unloading.',
        emphasis: 'primary',
      },
    ],
  },
  {
    id: 'acceptance',
    title: 'Delivery accepted',
    what: 'The shipper accepts delivery under the agreement. That starts the 30-day payment term.',
    who: ['shipper'],
    waits: 'Waiting for the proof of delivery.',
    done: (s) => s.acceptance === 'accepted',
    result: (s) =>
      `Accepted ${formatShort(s.acceptedAt ?? s.clock)} under agreement ${SHIPMENT.agreement}.`,
    choices: () => [
      {
        actor: 'shipper',
        command: { type: 'acceptDelivery' },
        label: 'Accept delivery',
        note: 'Acceptance is the contract party’s decision, not the carrier’s.',
        emphasis: 'primary',
      },
    ],
  },
  {
    id: 'invoice',
    title: 'Invoice raised',
    what: 'Delivery is accepted. The forwarder can now invoice, or the shipper can still dispute the delivery.',
    who: ['dispatcher'],
    waits: 'Waiting for the shipper to accept delivery.',
    done: (s) => s.receivable !== 'none',
    result: (s) =>
      `${SHIPMENT.invoiceNumber}, ${SHIPMENT.invoiceAmount}, due ${formatDate(s.invoiceDue ?? s.clock)}.`,
    choices: (s) => {
      const invoice: Choice = {
        actor: 'dispatcher',
        command: { type: 'raiseInvoice' },
        label: 'Raise invoice',
        note: 'The forwarder invoices the shipper. The factoring partner’s access opens.',
        emphasis: s.dispute === 'none' ? 'branch' : 'primary',
      };
      return s.dispute === 'none' ? [invoice, disputeChoice('branch')] : [invoice];
    },
  },
  {
    id: 'finance',
    title: 'Invoice financed',
    what: 'The factoring partner advances 90% of the invoice against the accepted delivery.',
    who: ['factor'],
    waits: 'Waiting for the invoice.',
    done: (s) => s.receivable === 'financed',
    result: () => `${euro(advanceCents())} advanced, 90% of ${SHIPMENT.invoiceAmount}.`,
    choices: (s) => [
      {
        actor: 'factor',
        command: { type: 'financeInvoice' },
        label: 'Finance the invoice',
        note: 'Only the factoring partner’s purpose-bound access covers financing.',
        emphasis: 'primary',
      },
      ...(s.dispute === 'none' ? [disputeChoice('optional', 'Or, before financing')] : []),
    ],
  },
];

const DISPUTE: StageDef[] = [
  {
    id: 'disputeRaised',
    title: 'Dispute raised',
    what: 'The shipper challenges the delivery after accepting it.',
    who: ['shipper'],
    // Shown only once raised: the step itself is offered from the invoice and finance stages.
    waits: '',
    done: (s) => s.dispute !== 'none',
    result: (s) =>
      `${s.disputeReason ?? DISPUTE_REASON}. Settlement hold on; the acceptance stays on record.`,
  },
  {
    id: 'evidence',
    title: 'Evidence added',
    what: 'Any party to the delivery can add evidence. Its tier says how far it can be trusted: E0 is a party’s own word, E1 is backed by a document, E2 is confirmed independently.',
    who: ['shipper', 'dispatcher', 'driver'],
    waits: 'Waiting for the dispute.',
    done: (s) => holds('corroboratingEvidence', s),
    result: (s) =>
      `${s.evidence.map((e) => `${e.id} ${e.tier}, ${TIER_PLAIN[e.tier]}`).join('; ')}.`,
    choices: (s) =>
      EVIDENCE_OPTIONS.filter((o) => !s.evidence.some((e) => e.title === o.title)).map((o) => ({
        actor: o.actor,
        command: { type: 'addEvidence', title: o.title, tier: o.tier },
        label: o.label,
        note: o.note,
        emphasis: 'primary',
      })),
  },
  {
    id: 'disputeResolved',
    title: 'Dispute resolved',
    what: 'The shipper resolves the dispute on the evidence. That needs an E1 or E2 item; a party’s own word is not enough.',
    who: ['shipper'],
    waits: 'Waiting for E1 or E2 evidence. A statement alone (E0) cannot settle it.',
    done: (s) => s.dispute === 'resolved',
    result: () => 'Resolved on the evidence. Settlement hold lifted; the acceptance stands.',
    choices: () => [
      {
        actor: 'shipper',
        command: { type: 'resolveDispute' },
        label: 'Resolve the dispute',
        note: 'Lifts the settlement hold, so the invoice can be financed.',
        emphasis: 'primary',
      },
    ],
  },
];

/** The stage an action belongs to, so its result can be shown in place. */
export const STAGE_OF: Record<ActionId, StageId> = {
  confirmPickup: 'pickup',
  addDelayNote: 'transit',
  reportArrival: 'transit',
  clearCustomsHold: 'customs',
  uploadPod: 'pod',
  acceptDelivery: 'acceptance',
  raiseInvoice: 'invoice',
  financeInvoice: 'finance',
  raiseDispute: 'disputeRaised',
  addEvidence: 'evidence',
  resolveDispute: 'disputeResolved',
};

/**
 * The main stage the dispute branch hangs from: the last one done before
 * the dispute was raised. Read from the steps taken when known, otherwise
 * from the state.
 */
export function disputeAfter(
  s: ShipmentState,
  history: readonly ActionId[],
): 'acceptance' | 'invoice' | 'finance' {
  const i = history.indexOf('raiseDispute');
  const before = i >= 0 ? history.slice(0, i) : null;
  const invoiced = before ? before.includes('raiseInvoice') : s.receivable !== 'none';
  const financed = before ? before.includes('financeInvoice') : s.receivable === 'financed';
  return financed ? 'finance' : invoiced ? 'invoice' : 'acceptance';
}

function ordered(s: ShipmentState, history: readonly ActionId[]): StageDef[] {
  if (s.dispute === 'none') return MAIN;
  const at = MAIN.findIndex((d) => d.id === disputeAfter(s, history)) + 1;
  return [...MAIN.slice(0, at), ...DISPUTE, ...MAIN.slice(at)];
}

const HOLD_WAIT: Partial<Record<StageId, string>> = {
  invoice: 'Waiting for the dispute to be resolved.',
  finance: 'Blocked: financing cannot start while the settlement hold is on.',
};

/**
 * Every stage in order, with the first one not yet done marked current.
 * While a dispute is open, stages after it say so.
 */
export function stages(s: ShipmentState, history: readonly ActionId[] = []): Stage[] {
  const defs = ordered(s, history);
  const current = defs.findIndex((d) => !d.done(s));
  const resolveAt = defs.findIndex((d) => d.id === 'disputeResolved');
  return defs.map((d, i) => {
    const done = d.done(s);
    const status: StageStatus = done ? 'done' : i === current ? 'current' : 'upcoming';
    const held = s.dispute === 'open' && resolveAt >= 0 && i > resolveAt;
    return {
      id: d.id,
      title: d.title,
      what: d.what,
      status,
      result: done ? d.result(s) : null,
      waitingFor: status === 'upcoming' ? (held && HOLD_WAIT[d.id]) || d.waits : null,
      who: d.who,
      choices: status === 'current' && d.choices ? d.choices(s) : [],
    };
  });
}

/** True once every stage is done and no dispute is open. */
export const complete = (s: ShipmentState): boolean =>
  s.receivable === 'financed' && s.dispute !== 'open';
