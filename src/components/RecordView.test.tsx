import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { INITIAL_STATE } from '@/domain/state';
import { RecordView } from './RecordView';

const row = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!;

describe('RecordView redaction', () => {
  it('redacts a withheld field instead of hiding it, and says who it is withheld from', () => {
    render(<RecordView role="shipper" state={INITIAL_STATE} />);
    const sub = row('Subcontract rate');
    expect(within(sub).queryByText(/€1,148/)).not.toBeInTheDocument();
    expect(within(sub).getByText('Withheld from Shipper')).toBeInTheDocument();
  });

  it('shows the value of a visible field', () => {
    render(<RecordView role="dispatcher" state={INITIAL_STATE} />);
    expect(within(row('Subcontract rate')).getByText('€1,148.00 net, all-in')).toBeInTheDocument();
  });

  it('explains why a field is withheld on request', async () => {
    const user = userEvent.setup();
    render(<RecordView role="shipper" state={INITIAL_STATE} />);
    const button = screen.getByRole('button', { name: 'Why is driver contact withheld?' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const reason = document.getElementById(button.getAttribute('aria-controls')!)!;
    expect(reason).toBeVisible();
    expect(reason).toHaveTextContent(/Withheld because: Personal contact details stay with/);
  });

  it('explains why a field is visible', async () => {
    const user = userEvent.setup();
    render(<RecordView role="customs" state={INITIAL_STATE} />);
    await user.click(screen.getByRole('button', { name: 'Why is tariff code visible?' }));
    expect(screen.getByText(/Determines duty and import controls/)).toBeVisible();
  });

  it('can show every reason at once', async () => {
    const user = userEvent.setup();
    render(<RecordView role="driver" state={INITIAL_STATE} />);
    await user.click(screen.getByRole('checkbox', { name: 'Show every reason' }));
    for (const b of screen.getAllByRole('button', { name: /^Why is/ })) {
      expect(b).toHaveAttribute('aria-expanded', 'true');
    }
  });

  it('withholds the whole factoring scope until the invoice is finalised', () => {
    const { rerender } = render(<RecordView role="factor" state={INITIAL_STATE} />);
    expect(screen.getAllByText('Withheld from Factoring partner')).toHaveLength(23);

    rerender(
      <RecordView
        role="factor"
        state={{
          ...INITIAL_STATE,
          receivable: 'invoiced',
          invoiceDue: '2027-01-02T09:00:00+01:00',
        }}
      />,
    );
    expect(screen.getAllByText('Withheld from Factoring partner')).toHaveLength(16);
    expect(within(row('Invoice')).getByText(/INV-SW-26-3318/)).toBeInTheDocument();
  });
});

describe('RecordView highlight', () => {
  it('marks the fields the last step opened or changed, for screen readers too', () => {
    render(
      <RecordView role="shipper" state={INITIAL_STATE} highlight={['eta']} highlightKey={4} />,
    );
    const eta = screen.getByText(/Estimated arrival/, { selector: 'dt' }).parentElement!;
    expect(eta).toHaveAttribute('data-changed');
    expect(eta).toHaveTextContent('Estimated arrival, changed by the last step');
    expect(row('Goods')).not.toHaveAttribute('data-changed');
  });
});
