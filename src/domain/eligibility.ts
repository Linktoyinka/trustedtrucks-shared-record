import type { ConditionId } from './conditions';
import { blockedBy, describeUnmet } from './machine';
import type { ActionId } from './policy';
import { ACTION_IDS, ACTIONS, mayPerform } from './policy';
import type { RoleId } from './roles';
import { ROLE_IDS, ROLES } from './roles';
import type { ShipmentState } from './state';

/**
 * Where the policy (who) meets the state machine (when). One answer per
 * capacity and action, with the reason the UI shows next to the control.
 */
export type Eligibility =
  | { status: 'allowed' }
  | { status: 'notYourCapacity'; actors: readonly RoleId[]; message: string }
  | { status: 'notYet'; unmet: ConditionId[]; message: string };

export function eligibility(role: RoleId, action: ActionId, s: ShipmentState): Eligibility {
  const rule = ACTIONS[action];
  if (!mayPerform(role, action)) {
    const who = rule.actors.map((r) => `${ROLES[r].role} (${ROLES[r].tier})`).join(' or ');
    return { status: 'notYourCapacity', actors: rule.actors, message: `${who}. ${rule.authority}` };
  }
  const missing = blockedBy(action, s);
  if (missing.length > 0) {
    return { status: 'notYet', unmet: missing, message: describeUnmet(missing) };
  }
  return { status: 'allowed' };
}

/** Actions each capacity could take right now. */
export function nextActions(s: ShipmentState): Record<RoleId, ActionId[]> {
  return Object.fromEntries(
    ROLE_IDS.map((r) => [r, ACTION_IDS.filter((a) => eligibility(r, a, s).status === 'allowed')]),
  ) as Record<RoleId, ActionId[]>;
}
