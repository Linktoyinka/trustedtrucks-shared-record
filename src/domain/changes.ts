import type { FieldId } from './policy';
import { FIELD_IDS, FIELDS, visibility } from './policy';
import type { RoleId } from './roles';
import { ROLES } from './roles';
import { fieldValue } from './shipment';
import type { ShipmentState } from './state';

/**
 * What one step changed for one party: fields it can now see, fields it
 * can no longer see, and visible fields whose value changed or arrived.
 * Read-only over policy and shipment values; used to explain a step in place.
 */
export interface FieldChanges {
  opened: FieldId[];
  closed: FieldId[];
  updated: FieldId[];
}

export function changesFor(
  role: RoleId,
  before: ShipmentState,
  after: ShipmentState,
): FieldChanges {
  const out: FieldChanges = { opened: [], closed: [], updated: [] };
  for (const f of FIELD_IDS) {
    const was = visibility(f, role, before).visible;
    const now = visibility(f, role, after).visible;
    if (!was && now) out.opened.push(f);
    else if (was && !now) out.closed.push(f);
    else if (now && fieldValue(f, before) !== fieldValue(f, after)) out.updated.push(f);
  }
  return out;
}

/** Fields worth highlighting for this party after a step. */
export const highlighted = (c: FieldChanges): FieldId[] => [...c.opened, ...c.updated];

/** "proof of delivery", but "CMR consignment note" keeps its capitals. */
const lower = (label: string) =>
  /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;

/** "a, b and c" */
export function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

const names = (fields: readonly FieldId[]) => listOf(fields.map((f) => lower(FIELDS[f].label)));

/** One or two plain sentences on what the step changed for this party. */
export function describeChanges(role: RoleId, c: FieldChanges): string {
  const who = `the ${ROLES[role].role}`;
  const Who = `The ${ROLES[role].role}`;
  const parts: string[] = [];
  if (c.opened.length > 0) parts.push(`${Who} can now see the ${names(c.opened)}.`);
  if (c.closed.length > 0) parts.push(`${Who} can no longer see the ${names(c.closed)}.`);
  if (c.updated.length > 0) {
    parts.push(
      parts.length > 0
        ? `Also changed: ${names(c.updated)}.`
        : `Changed for ${who}: ${names(c.updated)}.`,
    );
  }
  return parts.length > 0 ? parts.join(' ') : `Nothing changes in what ${who} sees on the record.`;
}
