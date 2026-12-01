import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ShipmentState } from '@/domain/state';
import { INITIAL_STATE } from '@/domain/state';
import { CaseState, NextActions, dimensions } from './CaseState';

const disputed: ShipmentState = {
  ...INITIAL_STATE,
  movement: 'delivered',
  customs: 'released',
  acceptance: 'accepted',
  receivable: 'invoiced',
  dispute: 'open',
  pod: { name: 'POD_TT00241_signed.pdf', size: '412 KB', at: '2026-12-02T18:04:00+01:00' },
  acceptedAt: '2026-12-02T19:14:00+01:00',
  invoiceDue: '2027-01-01T19:14:00+01:00',
  evidence: [
    {
      id: 'EV-01',
      title: 'Driver statement',
      tier: 'E0',
      addedBy: 'driver',
      at: '2026-12-03T14:00:00+01:00',
    },
  ],
};

describe('CaseState', () => {
  it('keeps acceptance and an open dispute as separate dimensions', () => {
    const d = Object.fromEntries(dimensions(disputed).map((x) => [x.label, x.value]));
    expect(d).toMatchObject({
      'Delivery acceptance': 'Accepted',
      Dispute: 'Open',
      'Settlement hold': 'Applied',
      Receivable: 'Invoiced',
    });
  });

  it('lists evidence with its quality tier and who added it', () => {
    render(<CaseState state={disputed} />);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('E0');
    expect(item).toHaveTextContent('EV-01 · Declared by a party · Carrier driver, 3 Dec, 14:00');
  });
});

describe('NextActions', () => {
  it('updates eligible actions per capacity and offers a switch to whoever can act', async () => {
    const user = userEvent.setup();
    const onSwitch = vi.fn();
    render(<NextActions state={disputed} role="shipper" onSwitch={onSwitch} />);
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]!).getByText('Add evidence')).toBeInTheDocument();
    expect(within(rows[3]!).getByText('Nothing at this point')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Act as Forwarder dispatcher' }));
    expect(onSwitch).toHaveBeenCalledWith('dispatcher');
  });
});
