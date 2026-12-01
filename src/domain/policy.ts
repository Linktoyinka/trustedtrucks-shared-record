import type { ConditionId } from './conditions';
import { holds } from './conditions';
import type { EventType } from './machine';
import type { RoleId } from './roles';
import type { ShipmentState } from './state';

/**
 * The permission policy for shipment TT/00241.
 *
 * Every field and every action is declared once here, with a rule per
 * acting capacity. The record view, the action bar, the matrix and the
 * tests all read from this object, so there is one place to change who
 * sees or does what, and one place that explains why.
 */

export type Access =
  | { see: true; because: string }
  | { see: false; because: string }
  /** Visible once a condition holds; until then withheld, explained by `until`. */
  | { see: 'once'; when: ConditionId; because: string; until: string };

export const FIELD_GROUPS = ['parties', 'agreement', 'cargo', 'route', 'documents'] as const;
export type FieldGroup = (typeof FIELD_GROUPS)[number];

export const GROUP_LABEL: Record<FieldGroup, string> = {
  parties: 'Parties',
  agreement: 'Agreement and rate',
  cargo: 'Cargo',
  route: 'Route',
  documents: 'Documents',
};

export interface FieldRule {
  label: string;
  group: FieldGroup;
  access: Record<RoleId, Access>;
}

const yes = (because: string): Access => ({ see: true, because });
const no = (because: string): Access => ({ see: false, because });
const onceInvoiced = (because: string): Access => ({
  see: 'once',
  when: 'invoiceFinalised',
  because,
  until:
    'Purpose-bound access opens when the invoice is finalised. Nothing before that is in scope.',
});

const FACTOR_OUT_OF_SCOPE =
  'Outside the factoring purpose: only the invoice and its delivery evidence are in scope.';
const DRIVER_NO_COMMERCIALS =
  'Commercial terms stay with company authority. The driver’s engagement covers carrying the goods, not pricing.';

export const FIELDS = {
  shipper: {
    label: 'Shipper',
    group: 'parties',
    access: {
      shipper: yes('Your own organisation, the contract party.'),
      dispatcher: yes('Customer under the transport agreement.'),
      driver: yes('Named as consignor on the CMR the driver carries.'),
      factor: onceInvoiced('Debtor of the receivable being financed.'),
      customs: yes('Named as consignor on the transit declaration.'),
    },
  },
  forwarder: {
    label: 'Forwarder',
    group: 'parties',
    access: {
      shipper: yes('Your counterparty under the agreement.'),
      dispatcher: yes('Your engaging organisation.'),
      driver: yes('The principal that subcontracted the carriage.'),
      factor: onceInvoiced('Creditor that assigns the receivable.'),
      customs: yes('Principal of the T1 transit.'),
    },
  },
  carrier: {
    label: 'Carrier',
    group: 'parties',
    access: {
      shipper: yes('Disclosed for terminal gate release and the CMR.'),
      dispatcher: yes('Subcontracted carrier under your order.'),
      driver: yes('Your engaging organisation.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('The carrier presents the goods under transit.'),
    },
  },
  consignee: {
    label: 'Consignee',
    group: 'parties',
    access: {
      shipper: yes('Delivery party you nominated.'),
      dispatcher: yes('Delivery party on the transport order.'),
      driver: yes('Needed to deliver and to obtain the signed POD.'),
      factor: no('The consignee is not a party to the receivable.'),
      customs: yes('Importer of record at destination.'),
    },
  },
  agreement: {
    label: 'Agreement',
    group: 'agreement',
    access: {
      shipper: yes('You signed it.'),
      dispatcher: yes('Your organisation signed it.'),
      driver: no('The driver acts on the transport order, not on the commercial agreement.'),
      factor: onceInvoiced('The agreement behind the invoice is in scope.'),
      customs: no('Not needed to discharge the transit.'),
    },
  },
  deliveryTerms: {
    label: 'Delivery terms',
    group: 'agreement',
    access: {
      shipper: yes('Term of your sale and of the agreement.'),
      dispatcher: yes('Defines where the forwarder’s responsibility ends.'),
      driver: no(DRIVER_NO_COMMERCIALS),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Delivery terms inform the customs value.'),
    },
  },
  paymentTerms: {
    label: 'Payment terms',
    group: 'agreement',
    access: {
      shipper: yes('Your payment obligation.'),
      dispatcher: yes('Needed to construct the invoice.'),
      driver: no(DRIVER_NO_COMMERCIALS),
      factor: onceInvoiced('Determines the receivable’s due date.'),
      customs: no('Payment terms between the parties are outside the customs purpose.'),
    },
  },
  customerRate: {
    label: 'Customer rate',
    group: 'agreement',
    access: {
      shipper: yes('The rate you agreed with the forwarder.'),
      dispatcher: yes('Your organisation’s selling rate.'),
      driver: no('Maasdelta Transport is not a party to the shipper–forwarder rate.'),
      factor: onceInvoiced('The invoiced amount is the receivable.'),
      customs: no('Inland freight after EU entry is not part of the customs value.'),
    },
  },
  subcontractRate: {
    label: 'Subcontract rate',
    group: 'agreement',
    access: {
      shipper: no(
        'Belongs to the forwarder–carrier agreement. You are not a party to it, so the margin stays private.',
      ),
      dispatcher: yes('Your organisation’s buying rate.'),
      driver: no(DRIVER_NO_COMMERCIALS),
      factor: no('Not part of the receivable being financed.'),
      customs: no('Not relevant to the customs value.'),
    },
  },
  goods: {
    label: 'Goods',
    group: 'cargo',
    access: {
      shipper: yes('Your goods.'),
      dispatcher: yes('Needed to plan the transport.'),
      driver: yes('Needed for safe loading and the CMR.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Required for the import declaration.'),
    },
  },
  grossWeight: {
    label: 'Gross weight',
    group: 'cargo',
    access: {
      shipper: yes('Declared by you.'),
      dispatcher: yes('Needed for vehicle planning.'),
      driver: yes('Axle loads and the CMR.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Required on the declaration.'),
    },
  },
  hsCode: {
    label: 'Tariff code',
    group: 'cargo',
    access: {
      shipper: yes('Your classification of the goods.'),
      dispatcher: yes('Used on the transit declaration.'),
      driver: no('Tariff classification is not needed to carry the goods.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Determines duty and import controls.'),
    },
  },
  customsValue: {
    label: 'Customs value',
    group: 'cargo',
    access: {
      shipper: yes('Value of your goods.'),
      dispatcher: yes('Sets the transit guarantee lodged by the forwarder.'),
      driver: no('The value of the goods is not shared with the vehicle crew.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Basis for duty and import VAT.'),
    },
  },
  seal: {
    label: 'Container and seal',
    group: 'cargo',
    access: {
      shipper: yes('Your container booking.'),
      dispatcher: yes('Checked at collection and delivery.'),
      driver: yes('The driver verifies the seal at collection.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('The customs seal must be intact for discharge.'),
    },
  },
  collection: {
    label: 'Collection',
    group: 'route',
    access: {
      shipper: yes('Origin you booked.'),
      dispatcher: yes('Origin on the transport order.'),
      driver: yes('Where to collect.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Place of loading on the transit declaration.'),
    },
  },
  delivery: {
    label: 'Delivery',
    group: 'route',
    access: {
      shipper: yes('Destination you booked.'),
      dispatcher: yes('Destination on the transport order.'),
      driver: yes('Where to deliver.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Authorised consignee location for the transit.'),
    },
  },
  vehicle: {
    label: 'Vehicle',
    group: 'route',
    access: {
      shipper: yes('Released to the terminal for gate-out.'),
      dispatcher: yes('Assigned under your order.'),
      driver: yes('Your vehicle.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Means of transport on the transit declaration.'),
    },
  },
  driverContact: {
    label: 'Driver contact',
    group: 'route',
    access: {
      shipper: no(
        'Personal contact details stay with the forwarder’s dispatch. You reach the dispatcher instead.',
      ),
      dispatcher: yes('Needed to manage the transport.'),
      driver: yes('Your own contact details.'),
      factor: no('Personal data outside the factoring purpose.'),
      customs: no('Customs contacts the declarant, not the driver.'),
    },
  },
  eta: {
    label: 'Estimated arrival',
    group: 'route',
    access: {
      shipper: yes('Shared journey context for the contract party.'),
      dispatcher: yes('You manage the plan.'),
      driver: yes('Your own plan.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('Needed to plan the presentation of the goods.'),
    },
  },
  cmr: {
    label: 'CMR consignment note',
    group: 'documents',
    access: {
      shipper: yes('Signed by you as consignor.'),
      dispatcher: yes('Transport document under your order.'),
      driver: yes('Travels with the goods.'),
      factor: no('The CMR is not part of the delivery evidence in scope.'),
      customs: yes('Supports the transit discharge.'),
    },
  },
  transitDocument: {
    label: 'Transit document (T1)',
    group: 'documents',
    access: {
      shipper: yes('Covers your goods in transit.'),
      dispatcher: yes('Lodged by your organisation as principal.'),
      driver: yes('Must accompany the goods.'),
      factor: no(FACTOR_OUT_OF_SCOPE),
      customs: yes('The procedure you discharge.'),
    },
  },
  pod: {
    label: 'Proof of delivery',
    group: 'documents',
    access: {
      shipper: yes('The basis on which you accept delivery.'),
      dispatcher: yes('Needed to construct the invoice.'),
      driver: yes('You obtain and upload it.'),
      factor: onceInvoiced('Delivery evidence behind the invoice is in scope.'),
      customs: no('A commercial record, outside the customs purpose.'),
    },
  },
  invoice: {
    label: 'Invoice',
    group: 'documents',
    access: {
      shipper: yes('Addressed to you.'),
      dispatcher: yes('Issued by your organisation.'),
      driver: no(DRIVER_NO_COMMERCIALS),
      factor: onceInvoiced('The receivable being financed.'),
      customs: no('The freight invoice is outside the customs purpose.'),
    },
  },
} as const satisfies Record<string, FieldRule>;

export type FieldId = keyof typeof FIELDS;
export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];

export interface Visibility {
  visible: boolean;
  /** Plain-English reason, phrased for the acting capacity. */
  reason: string;
  /** Set when access depends on a state condition. */
  conditional?: ConditionId;
}

/** Can this acting capacity see this field in this state, and why. */
export function visibility(field: FieldId, role: RoleId, state: ShipmentState): Visibility {
  return resolve(FIELDS[field].access[role], state);
}

function resolve(rule: Access, state: ShipmentState): Visibility {
  if (rule.see === 'once') {
    return holds(rule.when, state)
      ? { visible: true, reason: rule.because, conditional: rule.when }
      : { visible: false, reason: rule.until, conditional: rule.when };
  }
  return { visible: rule.see, reason: rule.because };
}

/* Actions: which acting capacity holds the authority to perform each one.
   When an action may happen is a state-machine concern (see machine.ts). */

export const ACTION_IDS = [
  'confirmPickup',
  'addDelayNote',
  'reportArrival',
  'clearCustomsHold',
  'uploadPod',
  'acceptDelivery',
  'raiseInvoice',
  'financeInvoice',
  'raiseDispute',
  'addEvidence',
  'resolveDispute',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export interface ActionRule {
  label: string;
  actors: readonly RoleId[];
  /** Why these capacities, and only these, hold the authority. */
  authority: string;
}

export const ACTIONS: Record<ActionId, ActionRule> = {
  confirmPickup: {
    label: 'Confirm pickup',
    actors: ['driver'],
    authority: 'The driver signs the CMR at collection and checks the seal in person.',
  },
  addDelayNote: {
    label: 'Add delay note',
    actors: ['driver', 'dispatcher'],
    authority:
      'Execution parties report on the journey: the driver on the road, the dispatcher in planning.',
  },
  reportArrival: {
    label: 'Report arrival',
    actors: ['driver'],
    authority: 'Only the party at the vehicle can state that the goods are at the delivery point.',
  },
  clearCustomsHold: {
    label: 'Clear customs hold',
    actors: ['customs'],
    authority: 'Only the customs broker’s purpose-bound access covers the declaration.',
  },
  uploadPod: {
    label: 'Upload POD',
    actors: ['driver'],
    authority: 'The driver obtains the consignee’s signature at unloading.',
  },
  acceptDelivery: {
    label: 'Accept delivery',
    actors: ['shipper'],
    authority: 'Acceptance is a decision of the contract party, not an observation by the carrier.',
  },
  raiseInvoice: {
    label: 'Raise invoice',
    actors: ['dispatcher'],
    authority: 'The forwarder is the creditor under the agreement and constructs the invoice.',
  },
  financeInvoice: {
    label: 'Finance invoice',
    actors: ['factor'],
    authority: 'Only the factoring partner’s PT-3 access is granted for financing this receivable.',
  },
  raiseDispute: {
    label: 'Raise dispute',
    actors: ['shipper'],
    authority:
      'The contract party that accepted delivery can challenge it. Acceptance stays on record.',
  },
  addEvidence: {
    label: 'Add evidence',
    actors: ['shipper', 'dispatcher', 'driver'],
    authority:
      'Parties to the execution may contribute evidence. Each item keeps its own quality tier.',
  },
  resolveDispute: {
    label: 'Resolve dispute',
    actors: ['shipper'],
    authority: 'The party that raised the dispute resolves or withdraws it.',
  },
};

export const mayPerform = (role: RoleId, action: ActionId): boolean =>
  ACTIONS[action].actors.includes(role);

/* Audit events: whose summaries each capacity may read. Every capacity can
   still verify the whole chain, because fingerprints are never withheld. */

export const EVENT_ACCESS: Record<EventType, Record<RoleId, Access>> = {
  movement: {
    shipper: yes('Journey events of your shipment.'),
    dispatcher: yes('You manage the transport.'),
    driver: yes('Your own journey.'),
    factor: no('Journey events are outside the factoring purpose.'),
    customs: yes('Movement determines when the goods are presented.'),
  },
  customs: {
    shipper: yes('Customs status of your goods.'),
    dispatcher: yes('Your organisation is principal of the transit.'),
    driver: yes('You present the goods.'),
    factor: no('Customs events are outside the factoring purpose.'),
    customs: yes('The procedure you handle.'),
  },
  document: {
    shipper: yes('Documents of your shipment.'),
    dispatcher: yes('Documents under your order.'),
    driver: yes('You produce the transport documents.'),
    factor: onceInvoiced('Delivery evidence behind the invoice is in scope.'),
    customs: no('Commercial documents are outside the customs purpose.'),
  },
  decision: {
    shipper: yes('Decisions under your agreement.'),
    dispatcher: yes('Decisions under your order.'),
    driver: no(DRIVER_NO_COMMERCIALS),
    factor: onceInvoiced('Acceptance and agreement behind the invoice are in scope.'),
    customs: no('Commercial decisions are outside the customs purpose.'),
  },
  finance: {
    shipper: yes('Your payment obligation.'),
    dispatcher: yes('Your organisation’s receivable.'),
    driver: no(DRIVER_NO_COMMERCIALS),
    factor: onceInvoiced('The receivable you finance.'),
    customs: no('Freight finance is outside the customs purpose.'),
  },
  dispute: {
    shipper: yes('You are a party to the dispute.'),
    dispatcher: yes('Your organisation is a party to the dispute.'),
    driver: yes('You may be asked to contribute evidence.'),
    factor: onceInvoiced('A dispute affects the receivable you finance.'),
    customs: no('Commercial disputes are outside the customs purpose.'),
  },
  note: {
    shipper: yes('Journey context for the contract party.'),
    dispatcher: yes('You manage the plan.'),
    driver: yes('Your own notes and the dispatcher’s.'),
    factor: no('Journey notes are outside the factoring purpose.'),
    customs: yes('Delays change when the goods are presented.'),
  },
};

/** Can this capacity read the summary of an event of this type, and why. */
export function eventVisibility(type: EventType, role: RoleId, state: ShipmentState): Visibility {
  return resolve(EVENT_ACCESS[type][role], state);
}
