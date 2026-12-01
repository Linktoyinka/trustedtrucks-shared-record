import { formatDate, formatShort } from '@/lib/time';
import type { Command } from './machine';
import type { ActionId } from './policy';
import type { RoleId } from './roles';
import { SHIPMENT, advanceCents, euro } from './shipment';
import type { ShipmentState } from './state';

/**
 * The shipment's progress as a list of stages, for the page's main control.
 * A presentation helper only: it reads the state and names, for each stage,
 * the one step that moves it on and the capacity that performs it. Whether
 * that step is allowed is still decided by eligibility() and transition().
 */

export const STAGE_IDS = [
  'pickup',
  'transit',
  'customs',
  'pod',
  'acceptance',
  'invoice',
  'finance',
] as const;
export type StageId = (typeof STAGE_IDS)[number];

/** One step a visitor can take from a stage: one action, one acting capacity. */
export interface Choice {
  actor: RoleId;
  command: Command;
  /** Verb phrase for the button, after the capacity: "Confirm pickup". */
  label: string;
  /** One line on what the step does. */
  note: string;
  /** primary: the step that moves the stage on. optional: a side step. */
  emphasis: 'primary' | 'optional';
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
  who: RoleId[];
  choices: Choice[];
}

interface StageDef {
  id: StageId;
  title: string;
  what: string;
  /** Shown while the stage is upcoming. */
  waits: string;
  done: (s: ShipmentState) => boolean;
  result: (s: ShipmentState) => string;
  choices: (s: ShipmentState) => Choice[];
}

export const DELAY_NOTE = {
  minutes: 45,
  note: 'Queue on the A2 at Bad Oeynhausen after a lorry breakdown',
} as const;

const totalDelay = (s: ShipmentState) => s.delays.reduce((sum, d) => sum + d.minutes, 0);

const DEFS: StageDef[] = [
  {
    id: 'pickup',
    waits: 'Ready now.',
    title: 'Pickup in Rotterdam',
    what: 'The driver collects the container at ECT Delta, checks the seal and signs the CMR.',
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
    waits: 'Waiting for the pickup.',
    title: 'Arrival in Berlin',
    what: 'The goods travel 694 km under a T1 transit. At the consignee, customs places a hold for a document check.',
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
      },
    ],
  },
  {
    id: 'customs',
    waits: 'Waiting for the truck to arrive in Berlin.',
    title: 'Customs cleared',
    what: 'The customs broker clears the hold and discharges the transit, so the goods can be unloaded.',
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
    waits: 'Waiting for customs to clear the goods.',
    title: 'Proof of delivery uploaded',
    what: 'The driver unloads at Berlin-Spandau and uploads the consignee’s signed proof of delivery.',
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
    waits: 'Waiting for the proof of delivery.',
    title: 'Delivery accepted',
    what: 'The shipper accepts delivery under the agreement. That starts the 30-day payment term.',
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
    waits: 'Waiting for the shipper to accept delivery.',
    title: 'Invoice raised',
    what: 'The forwarder invoices the shipper. This is the moment the factoring partner’s access opens.',
    done: (s) => s.receivable !== 'none',
    result: (s) =>
      `${SHIPMENT.invoiceNumber}, ${SHIPMENT.invoiceAmount}, due ${formatDate(s.invoiceDue ?? s.clock)}.`,
    choices: () => [
      {
        actor: 'dispatcher',
        command: { type: 'raiseInvoice' },
        label: 'Raise invoice',
        note: 'The forwarder is the creditor under the agreement.',
        emphasis: 'primary',
      },
    ],
  },
  {
    id: 'finance',
    waits: 'Waiting for the invoice.',
    title: 'Invoice financed',
    what: 'The factoring partner advances 90% of the invoice against the accepted delivery.',
    done: (s) => s.receivable === 'financed',
    result: () => `${euro(advanceCents())} advanced, 90% of ${SHIPMENT.invoiceAmount}.`,
    choices: () => [
      {
        actor: 'factor',
        command: { type: 'financeInvoice' },
        label: 'Finance the invoice',
        note: 'Only the factoring partner’s purpose-bound access covers financing.',
        emphasis: 'primary',
      },
    ],
  },
];

/** The stage an action belongs to, so its result can be shown in place. */
export const STAGE_OF: Partial<Record<ActionId, StageId>> = {
  confirmPickup: 'pickup',
  addDelayNote: 'transit',
  reportArrival: 'transit',
  clearCustomsHold: 'customs',
  uploadPod: 'pod',
  acceptDelivery: 'acceptance',
  raiseInvoice: 'invoice',
  financeInvoice: 'finance',
};

/** Every stage in order, with the first one not yet done marked current. */
export function stages(s: ShipmentState): Stage[] {
  const current = DEFS.findIndex((d) => !d.done(s));
  return DEFS.map((d, i) => {
    const done = d.done(s);
    const status: StageStatus = done ? 'done' : i === current ? 'current' : 'upcoming';
    const all = d.choices(s);
    return {
      id: d.id,
      title: d.title,
      what: d.what,
      status,
      result: done ? d.result(s) : null,
      waitingFor: status === 'upcoming' ? d.waits : null,
      who: all.filter((c) => c.emphasis === 'primary').map((c) => c.actor),
      choices: status === 'current' ? all : [],
    };
  });
}

/** True once every stage is done. */
export const complete = (s: ShipmentState): boolean => stages(s).every((x) => x.status === 'done');
