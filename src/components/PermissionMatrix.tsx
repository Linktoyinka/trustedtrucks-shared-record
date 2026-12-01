import { CONDITIONS, holds } from '@/domain/conditions';
import type { Access, FieldId } from '@/domain/policy';
import { ACTION_IDS, ACTIONS, FIELD_GROUPS, FIELD_IDS, FIELDS, GROUP_LABEL } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import type { IconName } from './Icon';
import { Icon } from './Icon';
import styles from './PermissionMatrix.module.css';

interface Cell {
  icon: IconName;
  text: string;
  tone: 'yes' | 'no' | 'cond';
}

function fieldCell(access: Access, state: ShipmentState): Cell {
  if (access.see === true) return { icon: 'eye', text: 'Sees', tone: 'yes' };
  if (access.see === false) return { icon: 'eyeOff', text: 'Withheld', tone: 'no' };
  const open = holds(access.when, state);
  return {
    icon: 'clock',
    text: `Once ${CONDITIONS[access.when].label.toLowerCase()}${open ? ', open now' : ''}`,
    tone: 'cond',
  };
}

const actionCell = (allowed: boolean): Cell =>
  allowed
    ? { icon: 'check', text: 'Performs', tone: 'yes' }
    : { icon: 'lock', text: 'No authority', tone: 'no' };

interface Row {
  key: string;
  label: string;
  cells: Record<RoleId, Cell>;
}

interface Section {
  title: string;
  rows: Row[];
}

export function matrixSections(state: ShipmentState): Section[] {
  const fieldRow = (f: FieldId): Row => ({
    key: f,
    label: FIELDS[f].label,
    cells: Object.fromEntries(
      ROLE_IDS.map((r) => [r, fieldCell(FIELDS[f].access[r], state)]),
    ) as Record<RoleId, Cell>,
  });
  return [
    ...FIELD_GROUPS.map((g) => ({
      title: GROUP_LABEL[g],
      rows: FIELD_IDS.filter((f) => FIELDS[f].group === g).map(fieldRow),
    })),
    {
      title: 'Actions',
      rows: ACTION_IDS.map((a) => ({
        key: a,
        label: ACTIONS[a].label,
        cells: Object.fromEntries(
          ROLE_IDS.map((r) => [r, actionCell(ACTIONS[a].actors.includes(r))]),
        ) as Record<RoleId, Cell>,
      })),
    },
  ];
}

function CellView({ cell }: { cell: Cell }) {
  return (
    <span className={styles.cell} data-tone={cell.tone}>
      <Icon name={cell.icon} size={15} />
      {cell.text}
    </span>
  );
}

export function PermissionMatrix({ role, state }: { role: RoleId; state: ShipmentState }) {
  const sections = matrixSections(state);

  return (
    <section className={styles.matrix} aria-labelledby="matrix-heading">
      <p className={styles.eyebrow}>
        <span>02</span> / Permission matrix
      </p>
      <h2 id="matrix-heading" className={styles.title}>
        Who sees what. Who does what.
      </h2>
      <p className={styles.lede}>
        Generated from the same policy object that drives the record and the actions. Your current
        capacity, {ROLES[role].role}, is highlighted.
      </p>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="sr-only">
            Field visibility and action authority for each acting capacity on TT/00241
          </caption>
          <thead>
            <tr>
              <td />
              {ROLE_IDS.map((r) => (
                <th key={r} scope="col" data-active={r === role || undefined}>
                  {ROLES[r].role}
                  <span className={styles.tier}>{ROLES[r].tier}</span>
                </th>
              ))}
            </tr>
          </thead>
          {sections.map((s) => (
            <tbody key={s.title}>
              <tr className={styles.groupRow}>
                <th scope="colgroup" colSpan={ROLE_IDS.length + 1}>
                  {s.title}
                </th>
              </tr>
              {s.rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  {ROLE_IDS.map((r) => (
                    <td key={r} data-active={r === role || undefined}>
                      <CellView cell={row.cells[r]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <div className={styles.stacked}>
        {sections.map((s, i) => (
          <details key={s.title} className={styles.stackGroup} open={i === 0}>
            <summary className={styles.stackTitle}>
              {s.title} <span className={styles.count}>({s.rows.length})</span>
            </summary>
            {s.rows.map((row) => (
              <div key={row.key} className={styles.stackItem}>
                <h3 className={styles.stackLabel}>{row.label}</h3>
                <dl className={styles.stackCells}>
                  {ROLE_IDS.map((r) => (
                    <div key={r} data-active={r === role || undefined}>
                      <dt>{ROLES[r].role}</dt>
                      <dd>
                        <CellView cell={row.cells[r]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </details>
        ))}
      </div>
    </section>
  );
}
