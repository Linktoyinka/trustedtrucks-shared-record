'use client';

import type { FormEvent } from 'react';
import { useId, useState } from 'react';
import { eligibility } from '@/domain/eligibility';
import type { Command } from '@/domain/machine';
import type { ActionId } from '@/domain/policy';
import { ACTION_IDS, ACTIONS } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { Icon } from './Icon';
import styles from './ActionPanel.module.css';

interface Props {
  role: RoleId;
  state: ShipmentState;
  perform: (cmd: Command) => Promise<void>;
}

export function ActionPanel({ role, state, perform }: Props) {
  const rows = ACTION_IDS.map((a) => ({ id: a, e: eligibility(role, a, state) }));
  const allowed = rows.filter((r) => r.e.status === 'allowed');
  const waiting = rows.filter((r) => r.e.status === 'notYet');
  const others = rows.filter((r) => r.e.status === 'notYourCapacity');

  return (
    <section className={styles.panel} aria-labelledby="actions-heading">
      <h2 id="actions-heading" className={styles.title}>
        Actions
      </h2>
      <p className={styles.lede}>
        As {ROLES[role].role}, {ROLES[role].tier}. One action, one acting capacity.
      </p>

      {allowed.length > 0 ? (
        <ul className={styles.list} aria-label="Available to you now">
          {allowed.map(({ id }) => (
            <li key={`${role}-${id}`}>
              <ActionControl action={id} role={role} perform={perform} />
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Nothing for this capacity to do at this point.</p>
      )}

      {waiting.length > 0 && (
        <>
          <h3 className={styles.sub}>Yours, not yet</h3>
          <ul className={styles.list}>
            {waiting.map(({ id, e }) => (
              <li key={id} className={styles.blocked}>
                <Icon name="clock" />
                <div>
                  <p className={styles.blockedLabel}>{ACTIONS[id].label}</p>
                  <p className={styles.blockedWhy}>{e.status === 'notYet' && e.message}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <details className={styles.others}>
        <summary>Held by other capacities ({others.length})</summary>
        <ul className={styles.list}>
          {others.map(({ id, e }) => (
            <li key={id} className={styles.blocked}>
              <Icon name="lock" />
              <div>
                <p className={styles.blockedLabel}>{ACTIONS[id].label}</p>
                <p className={styles.blockedWhy}>
                  {e.status === 'notYourCapacity' && <>Only {e.message}</>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

const EVIDENCE_DEFAULT: Record<RoleId, { title: string; tier: 'E0' | 'E1' | 'E2' }> = {
  shipper: { title: 'Consignee photos of the two damaged pallets, 6 images', tier: 'E1' },
  dispatcher: {
    title: 'Telematics door log: container closed from 06:52 until arrival',
    tier: 'E2',
  },
  driver: { title: 'Driver statement: loaded by terminal crane, seal intact', tier: 'E0' },
  factor: { title: '', tier: 'E0' },
  customs: { title: '', tier: 'E0' },
};

function ActionControl({
  action,
  role,
  perform,
}: {
  action: ActionId;
  role: RoleId;
  perform: (cmd: Command) => Promise<void>;
}) {
  const label = ACTIONS[action].label;
  const id = useId();
  const [minutes, setMinutes] = useState('45');
  const [note, setNote] = useState('Queue on the A2 at Bad Oeynhausen after a lorry breakdown');
  const [reason, setReason] = useState(
    'Two pallets with crushed corners; wear layer damaged on about 38 m²',
  );
  const [evidence, setEvidence] = useState(EVIDENCE_DEFAULT[role]);

  const submit = (cmd: Command) => (e: FormEvent) => {
    e.preventDefault();
    void perform(cmd);
  };

  if (action === 'addDelayNote') {
    return (
      <form
        className={styles.form}
        onSubmit={submit({ type: 'addDelayNote', minutes: Number(minutes), note })}
      >
        <div className={styles.formRow}>
          <label htmlFor={`${id}-min`}>Delay</label>
          <select id={`${id}-min`} value={minutes} onChange={(e) => setMinutes(e.target.value)}>
            {['15', '30', '45', '60', '90', '120'].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </div>
        <div className={styles.formRow}>
          <label htmlFor={`${id}-note`}>Note</label>
          <input
            id={`${id}-note`}
            value={note}
            maxLength={140}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <button type="submit" className={styles.primary}>
          {label} <Icon name="arrow" />
        </button>
      </form>
    );
  }

  if (action === 'raiseDispute') {
    return (
      <form className={styles.form} onSubmit={submit({ type: 'raiseDispute', reason })}>
        <div className={styles.formRow}>
          <label htmlFor={`${id}-reason`}>Reason</label>
          <textarea
            id={`${id}-reason`}
            rows={2}
            value={reason}
            maxLength={160}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <button type="submit" className={styles.primary}>
          {label} <Icon name="arrow" />
        </button>
      </form>
    );
  }

  if (action === 'addEvidence') {
    return (
      <form className={styles.form} onSubmit={submit({ type: 'addEvidence', ...evidence })}>
        <div className={styles.formRow}>
          <label htmlFor={`${id}-ev`}>Evidence</label>
          <input
            id={`${id}-ev`}
            value={evidence.title}
            maxLength={140}
            onChange={(e) => setEvidence({ ...evidence, title: e.target.value })}
          />
        </div>
        <div className={styles.formRow}>
          <label htmlFor={`${id}-tier`}>Quality tier</label>
          <select
            id={`${id}-tier`}
            value={evidence.tier}
            onChange={(e) =>
              setEvidence({ ...evidence, tier: e.target.value as 'E0' | 'E1' | 'E2' })
            }
          >
            <option value="E0">E0 · declared by a party</option>
            <option value="E1">E1 · corroborated by a document</option>
            <option value="E2">E2 · independently attested</option>
          </select>
        </div>
        <button type="submit" className={styles.primary}>
          {label} <Icon name="arrow" />
        </button>
      </form>
    );
  }

  return (
    <button
      type="button"
      className={styles.primary}
      onClick={() => void perform({ type: action } as Command)}
    >
      {label} <Icon name="arrow" />
    </button>
  );
}
