'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { FieldId } from '@/domain/policy';
import { FIELD_GROUPS, FIELD_IDS, FIELDS, GROUP_LABEL, visibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import { fieldValue } from '@/domain/shipment';
import type { ShipmentState } from '@/domain/state';
import { Icon } from './Icon';
import styles from './RecordView.module.css';

interface Props {
  role: RoleId;
  state: ShipmentState;
  /** Fields the last step opened or changed for this party. */
  highlight?: readonly FieldId[];
  /** Changes with every step, so a highlight plays again. */
  highlightKey?: number;
}

/** Bar widths for redactions, fixed per field so the length of a hidden value never leaks. */
const BAR_WIDTH = ['62%', '48%', '71%', '55%', '66%', '40%'];

export function RecordView({ role, state, highlight = [], highlightKey = 0 }: Props) {
  const [explainAll, setExplainAll] = useState(false);
  const switchId = useId();
  const firstRole = useRef(role);
  const [switched, setSwitched] = useState(false);
  useEffect(() => {
    if (role !== firstRole.current) setSwitched(true);
  }, [role]);

  return (
    <section
      className={styles.record}
      aria-labelledby="record-heading"
      data-switched={switched || undefined}
    >
      <header className={styles.head}>
        <h2 id="record-heading" className={styles.title}>
          The record, as the {ROLES[role].role} sees it
        </h2>
        <label className={styles.toggle} htmlFor={switchId}>
          <input
            id={switchId}
            type="checkbox"
            checked={explainAll}
            onChange={(e) => setExplainAll(e.target.checked)}
          />
          <span>Show every reason</span>
        </label>
      </header>

      {FIELD_GROUPS.map((group) => (
        <div key={`${role}-${group}`} className={styles.group}>
          <h3 className={styles.groupTitle}>{GROUP_LABEL[group]}</h3>
          <dl className={styles.fields}>
            {FIELD_IDS.filter((f) => FIELDS[f].group === group).map((f) => (
              <FieldRow
                key={highlight.includes(f) ? `${f}-${highlightKey}` : f}
                changed={highlight.includes(f)}
                field={f}
                role={role}
                state={state}
                forceOpen={explainAll}
                barWidth={BAR_WIDTH[FIELD_IDS.indexOf(f) % BAR_WIDTH.length] ?? '60%'}
              />
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

interface RowProps {
  field: FieldId;
  role: RoleId;
  state: ShipmentState;
  forceOpen: boolean;
  barWidth: string;
  changed?: boolean;
}

export function FieldRow({ field, role, state, forceOpen, barWidth, changed }: RowProps) {
  const [open, setOpen] = useState(false);
  const reasonId = useId();
  const { label } = FIELDS[field];
  const v = visibility(field, role, state);
  const value = fieldValue(field, state);
  const expanded = open || forceOpen;
  const who = ROLES[role].role;

  return (
    <div
      className={styles.row}
      data-visible={v.visible || undefined}
      data-changed={changed || undefined}
    >
      <dt className={styles.label}>
        {label}
        {changed && <span className="sr-only">, changed by the last step</span>}
      </dt>
      <dd className={styles.value}>
        {v.visible ? (
          value === null ? (
            <span className={styles.pending}>Not on the record yet</span>
          ) : (
            <span className={styles.text}>{value}</span>
          )
        ) : (
          <span className={styles.redacted} style={{ width: barWidth }}>
            <span className="sr-only">Withheld from {who}</span>
          </span>
        )}
        <button
          type="button"
          className={styles.why}
          aria-expanded={expanded}
          aria-controls={reasonId}
          onClick={() => setOpen((o) => !o)}
          disabled={forceOpen}
        >
          <Icon name={v.visible ? 'eye' : 'eyeOff'} />
          <span className="sr-only">
            Why is {label.toLowerCase()} {v.visible ? 'visible' : 'withheld'}?
          </span>
        </button>
        <p id={reasonId} className={styles.reason} hidden={!expanded}>
          <strong>{v.visible ? 'Visible because:' : 'Withheld because:'}</strong> {v.reason}
        </p>
      </dd>
    </div>
  );
}
