import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ACTION_IDS, FIELD_IDS, FIELDS, mayPerform, visibility } from '@/domain/policy';
import { ROLE_IDS } from '@/domain/roles';
import { INITIAL_STATE } from '@/domain/state';
import { PermissionMatrix, matrixSections } from './PermissionMatrix';

describe('permission matrix', () => {
  it('has one row per field and per action, generated from the policy', () => {
    const rows = matrixSections(INITIAL_STATE).flatMap((s) => s.rows);
    expect(rows.map((r) => r.key)).toEqual([...FIELD_IDS, ...ACTION_IDS]);
  });

  it('agrees with the policy for every cell', () => {
    const sections = matrixSections(INITIAL_STATE);
    const fieldRows = sections.slice(0, -1).flatMap((s) => s.rows);
    for (const row of fieldRows) {
      for (const r of ROLE_IDS) {
        const rule = FIELDS[row.key as (typeof FIELD_IDS)[number]].access[r];
        const cell = row.cells[r];
        if (rule.see === 'once') expect(cell.tone).toBe('cond');
        else
          expect(cell.text).toBe(
            visibility(row.key as (typeof FIELD_IDS)[number], r, INITIAL_STATE).visible
              ? 'Sees'
              : 'Withheld',
          );
      }
    }
    for (const row of sections.at(-1)!.rows) {
      for (const r of ROLE_IDS) {
        expect(row.cells[r].text).toBe(
          mayPerform(r, row.key as (typeof ACTION_IDS)[number]) ? 'Performs' : 'No authority',
        );
      }
    }
  });

  it('marks a conditional grant as open once the condition holds', () => {
    const row = matrixSections({ ...INITIAL_STATE, receivable: 'invoiced' })
      .flatMap((s) => s.rows)
      .find((r) => r.key === 'invoice')!;
    expect(row.cells.factor.text).toBe('Once invoice finalised, open now');
  });

  it('renders a table with a column per capacity and highlights the active one', () => {
    render(<PermissionMatrix role="customs" state={INITIAL_STATE} />);
    const table = screen.getByRole('table');
    const headers = within(table.querySelector('thead')!).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual([
      'ShipperPT-1',
      'Forwarder dispatcherPT-2',
      'Carrier driverPT-2',
      'Factoring partnerPT-3',
      'Customs brokerPT-3',
    ]);
    expect(headers[4]).toHaveAttribute('data-active');
    const row = within(table).getByRole('row', { name: /Subcontract rate/ });
    expect(within(row).getAllByText('Withheld')).toHaveLength(4);
  });
});
