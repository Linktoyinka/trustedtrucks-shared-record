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
  it('re-renders the record when the acting capacity changes', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);
    expect(screen.getByText(/21 of 23 fields visible/)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Carrier driver/ }));
    expect(
      screen.getByText(/15 of 23 fields visible/, { selector: 'p:not([role])' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('announcer')).toHaveTextContent(
      'Acting as Carrier driver, Maasdelta Transport B.V., PT-2.',
    );
  });

  it('explains a disallowed action and runs an allowed one', async () => {
    const user = userEvent.setup();
    render(<Workspace seedChain={seed} />);

    expect(screen.queryByRole('button', { name: /Confirm pickup/ })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Only Carrier driver \(PT-2\)\. The driver signs the CMR/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Carrier driver/ }));
    await user.click(screen.getByRole('button', { name: /Confirm pickup/ }));

    expect(
      await screen.findByText(/Pickup confirmed at ECT Delta/, {
        selector: '[data-testid=announcer]',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Arrived');
    expect(screen.getByRole('button', { name: /Report arrival/ })).toBeInTheDocument();
  });
});
