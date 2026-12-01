import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { transition } from '@/domain/machine';
import { INITIAL_STATE } from '@/domain/state';
import { StageList } from './StageList';

const inTransit = (() => {
  const t = transition(INITIAL_STATE, { type: 'confirmPickup' }, 'driver');
  if (!t.ok) throw new Error(t.message);
  return t.state;
})();

describe('StageList', () => {
  it('opens on a step someone can take, with a button naming the capacity', () => {
    render(<StageList state={INITIAL_STATE} steps={0} perform={vi.fn()} />);
    const current = screen.getByRole('listitem', { current: 'step' });
    expect(
      within(current).getByRole('heading', { name: /Pickup in Rotterdam/ }),
    ).toBeInTheDocument();
    expect(
      within(current).getByRole('button', { name: 'Carrier driver: Confirm pickup' }),
    ).toBeInTheDocument();
    expect(current).toHaveTextContent('Piotr Nowak, carrier driver at Maasdelta Transport B.V.');
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('mutes later stages and says what they wait for and who does them', () => {
    render(<StageList state={INITIAL_STATE} steps={0} perform={vi.fn()} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(items[2]).toHaveTextContent(
      'Customs broker · Waiting for the truck to arrive in Berlin.',
    );
  });

  it('performs the step in the capacity the button names', async () => {
    const user = userEvent.setup();
    const perform = vi.fn().mockResolvedValue(undefined);
    render(<StageList state={INITIAL_STATE} steps={0} perform={perform} />);
    await user.click(screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' }));
    expect(perform).toHaveBeenCalledWith({ type: 'confirmPickup' }, 'driver');
  });

  it('collapses a done stage to a tick and one line, and offers the delay note as a side step', async () => {
    const user = userEvent.setup();
    const perform = vi.fn().mockResolvedValue(undefined);
    render(<StageList state={inTransit} steps={1} perform={perform} />);
    const done = screen.getAllByRole('listitem')[0]!;
    expect(done).toHaveTextContent('Pickup in Rotterdam, done');
    expect(done).toHaveTextContent('Collected 2 Dec, 06:52. CMR signed, seal NL 0418827 intact.');
    expect(within(done).queryByRole('button')).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Forwarder dispatcher: Add a delay note' }),
    );
    expect(perform).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'addDelayNote', minutes: 45 }),
      'dispatcher',
    );
  });

  it('moves focus to the new current stage after a step', () => {
    const { rerender } = render(<StageList state={INITIAL_STATE} steps={0} perform={vi.fn()} />);
    expect(document.activeElement).toBe(document.body);
    rerender(<StageList state={inTransit} steps={1} perform={vi.fn()} />);
    expect(document.activeElement).toHaveTextContent('Arrival in Berlin');
  });
});
