'use client';

import { useEffect, useRef, useState } from 'react';
import type { Command } from '@/domain/machine';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { Choice, Stage } from '@/domain/stages';
import { stages } from '@/domain/stages';
import type { ShipmentState } from '@/domain/state';
import { Icon } from './Icon';
import styles from './StageList.module.css';

interface Props {
  state: ShipmentState;
  /** Number of steps taken so far; focus follows the shipment when it grows. */
  steps: number;
  perform: (cmd: Command, actor: RoleId) => Promise<void>;
}

const headingId = (id: string) => `stage-${id}`;

export function StageList({ state, steps, perform }: Props) {
  const list = stages(state);
  const [busy, setBusy] = useState(false);
  const seen = useRef(steps);

  // After a step, move focus to the stage that is now current, so keyboard
  // and screen reader users continue from where the shipment is.
  useEffect(() => {
    if (steps <= seen.current) {
      seen.current = steps;
      return;
    }
    seen.current = steps;
    const current = list.find((s) => s.status === 'current');
    if (current) document.getElementById(headingId(current.id))?.focus();
  });

  const take = async (c: Choice) => {
    setBusy(true);
    try {
      await perform(c.command, c.actor);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.stages} aria-labelledby="stages-heading">
      <h2 id="stages-heading" className={styles.title}>
        Move the shipment forward
      </h2>
      <p className={styles.lede}>
        Each step is taken by one company, acting in one capacity. The button says which.
      </p>

      <ol className={styles.list}>
        {list.map((stage, i) => (
          <StageItem key={stage.id} stage={stage} n={i + 1} busy={busy} onTake={take} />
        ))}
      </ol>
    </section>
  );
}

function StageItem({
  stage,
  n,
  busy,
  onTake,
}: {
  stage: Stage;
  n: number;
  busy: boolean;
  onTake: (c: Choice) => Promise<void>;
}) {
  const { status } = stage;
  const primary = stage.choices.filter((c) => c.emphasis === 'primary');
  const optional = stage.choices.filter((c) => c.emphasis === 'optional');

  return (
    <li
      className={styles.stage}
      data-status={status}
      aria-current={status === 'current' ? 'step' : undefined}
    >
      <span className={styles.mark} aria-hidden="true">
        {status === 'done' ? <Icon name="check" size={14} /> : n}
      </span>
      <div className={styles.body}>
        <h3 id={headingId(stage.id)} className={styles.name} tabIndex={-1}>
          {stage.title}
          <span className="sr-only">
            {status === 'done' ? ', done' : status === 'current' ? ', next step' : ', not yet'}
          </span>
        </h3>

        {status === 'done' && <p className={styles.result}>{stage.result}</p>}

        {status === 'upcoming' && (
          <p className={styles.waiting}>
            {stage.who.map((r) => ROLES[r].role).join(' or ')} · {stage.waitingFor}
          </p>
        )}

        {status === 'current' && (
          <>
            <p className={styles.what}>{stage.what}</p>
            <p className={styles.who}>
              <span className={styles.whoLabel}>Done by</span>{' '}
              {stage.who.map((r) => (
                <span key={r} className={styles.person}>
                  {ROLES[r].person}, {ROLES[r].role.toLowerCase()} at {ROLES[r].company}
                  <span className={styles.tier}>{ROLES[r].tier}</span>
                </span>
              ))}
            </p>
            {primary.map((c) => (
              <div key={c.command.type} className={styles.choice}>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => void onTake(c)}
                >
                  <span>
                    {ROLES[c.actor].role}: {c.label}
                  </span>
                  <Icon name="arrow" />
                </button>
                <p className={styles.note}>{c.note}</p>
              </div>
            ))}
            {optional.map((c) => (
              <div key={c.command.type} className={styles.optional}>
                <p className={styles.optionalLabel}>Optional, before arrival</p>
                <button
                  type="button"
                  className={styles.link}
                  disabled={busy}
                  onClick={() => void onTake(c)}
                >
                  {ROLES[c.actor].role}: {c.label}
                </button>
                <p className={styles.note}>{c.note}</p>
              </div>
            ))}
          </>
        )}
      </div>
    </li>
  );
}
