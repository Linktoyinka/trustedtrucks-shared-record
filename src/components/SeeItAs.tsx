'use client';

import type { KeyboardEvent } from 'react';
import { useRef } from 'react';
import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES, TIER_LABEL } from '@/domain/roles';
import styles from './SeeItAs.module.css';

interface Props {
  viewer: RoleId;
  onChange: (role: RoleId) => void;
  /** "7 of 23 fields visible." for the current viewer. */
  visible: string;
  /** Id of the panel the tabs control. */
  panelId: string;
}

export const tabId = (r: RoleId) => `see-as-${r}`;
const shortCompany = (c: string) => c.replace(/ (B\.V\.|GmbH)$/, '');

const KEY_STEP: Record<string, (i: number, last: number) => number> = {
  ArrowRight: (i, last) => (i === last ? 0 : i + 1),
  ArrowLeft: (i, last) => (i === 0 ? last : i - 1),
  Home: () => 0,
  End: (_, last) => last,
};

/**
 * Looking at the record through one party's eyes. Choosing a tab changes
 * what the record shows, never who performs the next stage.
 */
export function SeeItAs({ viewer, onChange, visible, panelId }: Props) {
  const tabs = useRef<Partial<Record<RoleId, HTMLButtonElement | null>>>({});
  const active = ROLES[viewer];

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const to = ROLE_IDS[step(ROLE_IDS.indexOf(viewer), ROLE_IDS.length - 1)]!;
    onChange(to);
    tabs.current[to]?.focus();
  };

  return (
    <section className={styles.see} aria-labelledby="see-heading">
      <h2 id="see-heading" className={styles.title}>
        See it as
      </h2>
      <div role="tablist" aria-label="See the record as" className={styles.tabs} onKeyDown={onKey}>
        {ROLE_IDS.map((r) => {
          const selected = r === viewer;
          return (
            <button
              key={r}
              ref={(el) => {
                tabs.current[r] = el;
              }}
              id={tabId(r)}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              onClick={() => onChange(r)}
            >
              <span className={styles.role}>{ROLES[r].role}</span>
              <span className={styles.meta}>
                {ROLES[r].tier} · {shortCompany(ROLES[r].company)}
              </span>
            </button>
          );
        })}
      </div>

      <p className={styles.summary}>
        Viewing as the {active.role}: <strong>{visible}</strong>
      </p>
      <p className={styles.hint}>Viewing does not change who takes the next step.</p>

      <div className={styles.profile}>
        <p className={styles.person}>
          {active.person}, {active.position}, {active.company}
          <span className={styles.tier}>
            {active.tier} · {TIER_LABEL[active.tier]}
          </span>
        </p>
        <details className={styles.more}>
          <summary>Purpose, scope and validity</summary>
          <dl className={styles.terms}>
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
        </details>
      </div>
    </section>
  );
}
