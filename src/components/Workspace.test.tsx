import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AuditEvent } from '@/domain/chain';
import { buildChain } from '@/domain/chain';
import { SEED_EVENTS } from '@/domain/seed';
import { Workspace } from './Workspace';

let seed: AuditEvent[];
beforeAll(async () => {
  seed = await buildChain(SEED_EVENTS);
});

describe('Workspace', () => {
  it('changes what the record shows when the viewer changes, without changing the next step', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);
    expect(screen.getByText(/Viewing as the Shipper/)).toHaveTextContent(
      '21 of 23 fields visible.',
    );

    await user.click(screen.getByRole('tab', { name: /Carrier driver/ }));
    expect(screen.getByText(/Viewing as the Carrier driver/)).toHaveTextContent(
      '15 of 23 fields visible.',
    );
    expect(screen.getByRole('tabpanel', { name: /Carrier driver/ })).toHaveTextContent(
      'The record, as the Carrier driver sees it',
    );
    expect(screen.getByTestId('announcer')).toHaveTextContent('Viewing as Carrier driver.');
    expect(screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' })).toBeEnabled();
  });

  it('runs a step from the stage list in the named capacity and records it', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);

    await user.click(screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' }));

    expect(
      await screen.findByText(
        /Pickup confirmed at ECT Delta.*Event 4 recorded for Carrier driver/,
        {
          selector: '[data-testid=announcer]',
        },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent(
      'Arrival in Berlin',
    );
    expect(
      screen.getByRole('button', { name: 'Carrier driver: Report arrival' }),
    ).toBeInTheDocument();
  });

  it('starts again from the confirmed order', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);
    await user.click(screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' }));
    await screen.findByRole('button', { name: 'Carrier driver: Report arrival' });
    await user.click(screen.getByRole('button', { name: 'Start again' }));
    expect(
      screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('announcer')).toHaveTextContent('Started again');
  });

  it('shows the result in place: the event, and what opened for the party being viewed', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);
    await user.click(screen.getByRole('tab', { name: /Factoring partner/ }));
    expect(screen.getByText(/Viewing as the Factoring partner/)).toHaveTextContent(
      '0 of 23 fields visible.',
    );
    for (const name of [
      'Carrier driver: Confirm pickup',
      'Carrier driver: Report arrival',
      'Customs broker: Clear the customs hold',
      'Carrier driver: Upload the POD',
      'Shipper: Accept delivery',
      'Forwarder dispatcher: Raise invoice',
    ]) {
      await user.click(await screen.findByRole('button', { name }));
    }
    const result = await screen.findByRole('group', { name: 'Result of this step' });
    expect(result).toHaveTextContent('Event 9 recorded. Jonas Albrecht as Forwarder dispatcher');
    expect(result).toHaveTextContent('The Factoring partner can now see the shipper, forwarder');
    expect(screen.getByText(/Viewing as the Factoring partner/)).toHaveTextContent(
      '7 of 23 fields visible.',
    );
    const panel = screen.getByRole('tabpanel');
    expect(panel.querySelectorAll('[data-changed]')).toHaveLength(7);
    expect(screen.getByTestId('announcer')).toHaveTextContent(
      'The Factoring partner can now see the shipper',
    );
    expect(document.activeElement).toHaveTextContent('Invoice financed');
  });
});
