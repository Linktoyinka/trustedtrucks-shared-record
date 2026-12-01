'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Command } from '@/domain/machine';
import type { ActionId } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { Choice, Stage } from '@/domain/stages';
import { TIER_PLAIN, stages } from '@/domain/stages';
import type { ShipmentState } from '@/domain/state';
import { settlementHold } from '@/domain/state';
import { Icon } from './Icon';
import styles from './StageList.module.css';

interface Props {
  state: ShipmentState;
  /** Actions taken so far; focus follows the shipment when this grows. */
  history: readonly ActionId[];
  perform: (cmd: Command, actor: RoleId) => Promise<void>;
  /** Extra content for a stage, such as the result of the step just taken. */
  slot?: (stage: Stage) => ReactNode;
}

const headingId = (id: string) => `stage-${id}`;
const choiceKey = (c: Choice) => `${c.actor}-${c.command.type}-${c.label}`;

export function StageList({ state, history, perform, slot }: Props) {
  const list = stages(state, history);
  const [busy, setBusy] = useState(false);
  const steps = history.length;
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
    // At the end there is no current stage; the proof check comes next.
    document.getElementById(current ? headingId(current.id) : 'check-heading')?.focus();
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

      {settlementHold(state) && (
        <p className={styles.hold}>
          <Icon name="lock" size={16} />
          <span>
            <strong>Settlement hold on.</strong> The acceptance stays on record, but the invoice
            cannot be financed until the dispute is resolved.
          </span>
        </p>
      )}

      <ol className={styles.list}>
        {list.map((stage, i) => (
          <StageItem
            key={stage.id}
            stage={stage}
            state={state}
            n={i + 1}
            busy={busy}
            onTake={take}
            extra={slot?.(stage)}
          />
        ))}
      </ol>
    </section>
  );
}

interface ItemProps {
  stage: Stage;
  state: ShipmentState;
  n: number;
  busy: boolean;
  onTake: (c: Choice) => Promise<void>;
  extra: ReactNode;
}

function StageItem({ stage, state, n, busy, onTake, extra }: ItemProps) {
  const { status } = stage;
  const primary = stage.choices.filter((c) => c.emphasis === 'primary');
  const branch = stage.choices.filter((c) => c.emphasis === 'branch');
  const optional = stage.choices.filter((c) => c.emphasis === 'optional');
  // Several equal steps (the evidence) read as a choice, not as several calls to action.
  const several = primary.length > 1;

  const button = (c: Choice, look: 'primary' | 'outline') => (
    <button
      type="button"
      className={look === 'primary' ? styles.primary : styles.outline}
      disabled={busy}
      onClick={() => void onTake(c)}
    >
      <span>
        {ROLES[c.actor].role}: {c.label}
      </span>
      <Icon name="arrow" />
    </button>
  );

  return (
    <li
      className={styles.stage}
      data-status={status}
      data-branch={stage.id.startsWith('dispute') || stage.id === 'evidence' || undefined}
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
            {!several && branch.length === 0 && (
              <p className={styles.who}>
                <span className={styles.whoLabel}>Done by</span>{' '}
                {stage.who.map((r) => (
                  <span key={r} className={styles.person}>
                    {ROLES[r].person}, {ROLES[r].role.toLowerCase()} at {ROLES[r].company}
                    <span className={styles.tier}>{ROLES[r].tier}</span>
                  </span>
                ))}
              </p>
            )}

            {stage.id === 'evidence' && state.evidence.length > 0 && (
              <ul className={styles.evidence} aria-label="Evidence so far">
                {state.evidence.map((e) => (
                  <li key={e.id}>
                    <span className={styles.evTier}>{e.tier}</span>
                    <span>
                      {e.title}{' '}
                      <span className={styles.evMeta}>
                        {e.id}, {TIER_PLAIN[e.tier]}, from the {ROLES[e.addedBy].role}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {branch.length > 0 && (
              <div className={styles.branch}>
                <p className={styles.branchLead}>Two ways forward:</p>
                {branch.map((c, i) => (
                  <div key={choiceKey(c)} className={styles.choice}>
                    {button(c, i === 0 ? 'primary' : 'outline')}
                    <p className={styles.note}>{c.note}</p>
                  </div>
                ))}
              </div>
            )}

            {several && <p className={styles.branchLead}>Add one item at a time:</p>}
            {primary.map((c) => (
              <div key={choiceKey(c)} className={styles.choice}>
                {button(c, several ? 'outline' : 'primary')}
                <p className={styles.note}>{c.note}</p>
              </div>
            ))}

            {optional.map((c) => (
              <div key={choiceKey(c)} className={styles.optional}>
                <p className={styles.optionalLabel}>{c.lead}</p>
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

        {extra}
      </div>
    </li>
  );
}
