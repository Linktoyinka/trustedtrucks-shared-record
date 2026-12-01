import { nextActions } from '@/domain/eligibility';
import { ACTIONS } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { EVIDENCE_TIERS, settlementHold } from '@/domain/state';
import { formatShort } from '@/lib/time';
import type { IconName } from './Icon';
import { Icon } from './Icon';
import styles from './CaseState.module.css';

interface Dimension {
  label: string;
  value: string;
  icon: IconName;
}

const MOVEMENT = {
  confirmed: 'Awaiting collection',
  inTransit: 'In transit',
  arrived: 'At the consignee',
  delivered: 'Delivered',
} as const;
const CUSTOMS = { inTransit: 'T1 open', hold: 'On hold', released: 'Released' } as const;
const RECEIVABLE = { none: 'Not invoiced', invoiced: 'Invoiced', financed: 'Financed' } as const;
const DISPUTE = { none: 'No dispute', open: 'Open', resolved: 'Resolved' } as const;

/** Independent dimensions: none of them collapses into another. */
export function dimensions(s: ShipmentState): Dimension[] {
  const hold = settlementHold(s);
  return [
    {
      label: 'Movement',
      value: MOVEMENT[s.movement],
      icon: s.movement === 'delivered' ? 'check' : 'dot',
    },
    { label: 'Customs', value: CUSTOMS[s.customs], icon: s.customs === 'hold' ? 'lock' : 'dot' },
    {
      label: 'Delivery acceptance',
      value: s.acceptance === 'accepted' ? 'Accepted' : 'Pending',
      icon: s.acceptance === 'accepted' ? 'check' : 'ring',
    },
    {
      label: 'Dispute',
      value: DISPUTE[s.dispute],
      icon: s.dispute === 'open' ? 'info' : s.dispute === 'resolved' ? 'check' : 'ring',
    },
    {
      label: 'Settlement hold',
      value: hold ? 'Applied' : 'None',
      icon: hold ? 'lock' : 'ring',
    },
    {
      label: 'Receivable',
      value: RECEIVABLE[s.receivable],
      icon: s.receivable === 'none' ? 'ring' : 'check',
    },
  ];
}

export function CaseState({ state }: { state: ShipmentState }) {
  return (
    <section className={styles.box} aria-labelledby="state-heading">
      <h2 id="state-heading" className={styles.title}>
        Case state
      </h2>
      <dl className={styles.dims}>
        {dimensions(state).map((d) => (
          <div key={d.label}>
            <dt>{d.label}</dt>
            <dd>
              <Icon name={d.icon} size={14} />
              {d.value}
            </dd>
          </div>
        ))}
      </dl>

      {state.evidence.length > 0 && (
        <>
          <h3 className={styles.sub}>Evidence on the dispute</h3>
          <ul className={styles.evidence}>
            {state.evidence.map((e) => (
              <li key={e.id}>
                <span className={styles.tier} title={EVIDENCE_TIERS[e.tier]}>
                  {e.tier}
                </span>
                <span>
                  {e.title}
                  <span className={styles.meta}>
                    {e.id} · {EVIDENCE_TIERS[e.tier]} · {ROLES[e.addedBy].role}, {formatShort(e.at)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function NextActions({
  state,
  role,
  onSwitch,
}: {
  state: ShipmentState;
  role: RoleId;
  onSwitch: (r: RoleId) => void;
}) {
  const next = nextActions(state);
  return (
    <section className={styles.box} aria-labelledby="next-heading">
      <h2 id="next-heading" className={styles.title}>
        Who can act next
      </h2>
      <ul className={styles.next}>
        {ROLE_IDS.map((r) => (
          <li key={r} data-active={r === role || undefined}>
            <div>
              <p className={styles.nextRole}>{ROLES[r].role}</p>
              <p className={styles.nextActions}>
                {next[r].length > 0
                  ? next[r].map((a) => ACTIONS[a].label).join(', ')
                  : 'Nothing at this point'}
              </p>
            </div>
            {r !== role && next[r].length > 0 && (
              <button type="button" className={styles.switch} onClick={() => onSwitch(r)}>
                <Icon name="swap" size={16} />
                <span className="sr-only">Act as {ROLES[r].role}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
