/**
 * The five acting capacities that touch shipment TT/00241.
 * Business profile and tier wording follow the network's public vocabulary:
 * a profile describes participation, the tier carries the authority.
 */
export const ROLE_IDS = ['shipper', 'dispatcher', 'driver', 'factor', 'customs'] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export type Tier = 'PT-1' | 'PT-2' | 'PT-3';

export const TIER_LABEL: Record<Tier, string> = {
  'PT-1': 'Company authority',
  'PT-2': 'Delegated capacity',
  'PT-3': 'Assigned service scope',
};

export interface ActingCapacity {
  id: RoleId;
  /** Short name used in the switcher and the matrix. */
  role: string;
  /** Business profile from the network's 17 profiles. */
  profile: string;
  person: string;
  position: string;
  company: string;
  tier: Tier;
  /** How the authority is held, in the network's terms. */
  capacity: string;
  purpose: string;
  scope: string;
  validUntil: string;
}

export const ROLES: Record<RoleId, ActingCapacity> = {
  shipper: {
    id: 'shipper',
    role: 'Shipper',
    profile: 'International Shipper',
    person: 'Femke de Wit',
    position: 'Head of logistics',
    company: 'Oostkade Trading B.V.',
    tier: 'PT-1',
    capacity: 'PT-1 · company authority of Oostkade Trading B.V.',
    purpose: 'Contract party to transport agreement AG-2026-1187',
    scope: 'Agreement, customer rate, cargo, route, delivery evidence and invoice',
    validUntil: 'For the life of the agreement',
  },
  dispatcher: {
    id: 'dispatcher',
    role: 'Forwarder dispatcher',
    profile: 'Forwarder',
    person: 'Jonas Albrecht',
    position: 'Road dispatcher',
    company: 'Spreewerk Spedition GmbH',
    tier: 'PT-2',
    capacity: 'PT-2 · PT2MU, engaged by Spreewerk Spedition GmbH',
    purpose: 'Plan, execute and invoice the transport order',
    scope: 'Full shipment record, both rate levels, delay notes and invoice construction',
    validUntil: 'While the engagement with Spreewerk is current',
  },
  driver: {
    id: 'driver',
    role: 'Carrier driver',
    profile: 'Carrier',
    person: 'Piotr Nowak',
    position: 'Driver, tractor BV-418-K',
    company: 'Maasdelta Transport B.V.',
    tier: 'PT-2',
    capacity: 'PT-2 · PT2MU, engaged by Maasdelta Transport B.V.',
    purpose: 'Carry out collection, transit and delivery',
    scope: 'Cargo, seal, addresses, ETA, CMR, transit document and proof of delivery',
    validUntil: 'Until delivery of TT/00241',
  },
  factor: {
    id: 'factor',
    role: 'Factoring partner',
    profile: 'Factoring Service Provider',
    person: 'Selin Aydın',
    position: 'Receivables analyst',
    company: 'Havelland Factoring GmbH',
    tier: 'PT-3',
    capacity: 'PT-3 · purpose-bound access granted by Spreewerk Spedition GmbH',
    purpose: 'Assess and finance the freight receivable for TT/00241',
    scope: 'Finalised invoice, agreement terms behind it and the accepted delivery evidence',
    validUntil: '31 Jan 2027',
  },
  customs: {
    id: 'customs',
    role: 'Customs broker',
    profile: 'Customs Broker',
    person: 'Martina Kessler',
    position: 'Customs declarant',
    company: 'Kessler Zolldienst GmbH',
    tier: 'PT-3',
    capacity: 'PT-3 · purpose-bound access granted by Oostkade Trading B.V.',
    purpose: 'Discharge transit MRN 26NLT1A9C4X07Q2RM5 and clear the goods for import',
    scope: 'Parties, cargo, tariff data, customs value, seal and transport documents',
    validUntil: 'Until the transit is discharged, latest 9 Dec 2026',
  },
};
