import type { AuditEventBody } from './chain';
import { ROLES } from './roles';

/** Events already on the record when the scenario opens. Sample data. */
export const SEED_EVENTS: Omit<AuditEventBody, 'seq'>[] = [
  {
    at: '2026-11-30T14:12:00+01:00',
    type: 'decision',
    actor: 'shipper',
    person: ROLES.shipper.person,
    capacity: ROLES.shipper.capacity,
    summary: 'Transport order confirmed under agreement AG-2026-1187 at €1,486.20 net.',
  },
  {
    at: '2026-11-30T15:47:00+01:00',
    type: 'decision',
    actor: 'dispatcher',
    person: ROLES.dispatcher.person,
    capacity: ROLES.dispatcher.capacity,
    summary: 'Carriage subcontracted to Maasdelta Transport B.V.; tractor BV-418-K assigned.',
  },
  {
    at: '2026-12-01T16:38:00+01:00',
    type: 'customs',
    actor: 'dispatcher',
    person: ROLES.dispatcher.person,
    capacity: ROLES.dispatcher.capacity,
    summary: 'T1 transit declaration lodged, MRN 26NLT1A9C4X07Q2RM5, office of destination Berlin.',
  },
];
