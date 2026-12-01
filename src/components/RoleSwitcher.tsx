'use client';

import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES, TIER_LABEL } from '@/domain/roles';
import styles from './RoleSwitcher.module.css';

interface Props {
  role: RoleId;
  onChange: (role: RoleId) => void;
  /** e.g. "14 of 23 fields visible" for the active capacity. */
  visibleSummary: string;
}

export function RoleSwitcher({ role, onChange, visibleSummary }: Props) {
  const active = ROLES[role];
  return (
    <section className={styles.band} aria-labelledby="acting-as">
      <div className={styles.inner}>
        <fieldset className={styles.options}>
          <legend id="acting-as" className={styles.legend}>
            Acting as
          </legend>
          {ROLE_IDS.map((id) => {
            const r = ROLES[id];
            return (
              <label key={id} className={styles.option} data-active={id === role || undefined}>
                <input
                  type="radio"
                  name="acting-capacity"
                  value={id}
                  checked={id === role}
                  onChange={() => onChange(id)}
                  className={styles.radio}
                />
                <span className={styles.optionRole}>{r.role}</span>
                <span className={styles.optionMeta}>
                  {r.tier} · {r.company.replace(/ (B\.V\.|GmbH)$/, '')}
                </span>
              </label>
            );
          })}
        </fieldset>

        <div className={styles.capacity}>
          <p className={styles.tier}>
            <span className={styles.tierCode}>{active.tier}</span>
            <span aria-hidden="true">/</span>
            <span>{TIER_LABEL[active.tier]}</span>
          </p>
          <p className={styles.person}>
            {active.person}
            <span className={styles.position}>
              {active.position}, {active.company}
            </span>
          </p>
          <dl className={styles.terms}>
            <div>
              <dt>Profile</dt>
              <dd>{active.profile}</dd>
            </div>
            <div>
              <dt>Capacity</dt>
              <dd>{active.capacity}</dd>
            </div>
            <div>
              <dt>Purpose</dt>
              <dd>{active.purpose}</dd>
            </div>
            <div>
              <dt>Scope</dt>
              <dd>{active.scope}</dd>
            </div>
            <div>
              <dt>Valid</dt>
              <dd>{active.validUntil}</dd>
            </div>
          </dl>
          <p className={styles.summary}>{visibleSummary}</p>
        </div>
      </div>
    </section>
  );
}
