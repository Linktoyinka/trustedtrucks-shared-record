import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Command } from '@/domain/machine';
import { transition } from '@/domain/machine';
import type { RoleId } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { INITIAL_STATE } from '@/domain/state';
import { StageList } from './StageList';

function run(steps: [RoleId, Command][]): ShipmentState {
  return steps.reduce((s, [actor, cmd]) => {
    const t = transition(s, cmd, actor);
    if (!t.ok) throw new Error(t.message);
    return t.state;
  }, INITIAL_STATE);
}

const inTransit = run([['driver', { type: 'confirmPickup' }]]);
const ACCEPT: [RoleId, Command][] = [
  ['driver', { type: 'confirmPickup' }],
  ['driver', { type: 'reportArrival' }],
  ['customs', { type: 'clearCustomsHold' }],
  ['driver', { type: 'uploadPod' }],
  ['shipper', { type: 'acceptDelivery' }],
];
const accepted = run(ACCEPT);
const disputed = run([
  ...ACCEPT,
  ['shipper', { type: 'raiseDispute', reason: 'Two damaged pallets' }],
  ['driver', { type: 'addEvidence', title: 'Driver statement', tier: 'E0' }],
]);

describe('StageList', () => {
  it('opens on a step someone can take, with a button naming the capacity', () => {
    render(<StageList state={INITIAL_STATE} history={[]} perform={vi.fn()} />);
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
    render(<StageList state={INITIAL_STATE} history={[]} perform={vi.fn()} />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(items[2]).toHaveTextContent(
      'Customs broker · Waiting for the truck to arrive in Berlin.',
    );
  });

  it('performs the step in the capacity the button names', async () => {
    const user = userEvent.setup();
    const perform = vi.fn().mockResolvedValue(undefined);
    render(<StageList state={INITIAL_STATE} history={[]} perform={perform} />);
    await user.click(screen.getByRole('button', { name: 'Carrier driver: Confirm pickup' }));
    expect(perform).toHaveBeenCalledWith({ type: 'confirmPickup' }, 'driver');
  });

  it('collapses a done stage to a tick and one line, and offers the delay note as a side step', async () => {
    const user = userEvent.setup();
    const perform = vi.fn().mockResolvedValue(undefined);
    render(<StageList state={inTransit} history={['confirmPickup']} perform={perform} />);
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
    const { rerender } = render(<StageList state={INITIAL_STATE} history={[]} perform={vi.fn()} />);
    expect(document.activeElement).toBe(document.body);
    rerender(<StageList state={inTransit} history={['confirmPickup']} perform={vi.fn()} />);
    expect(document.activeElement).toHaveTextContent('Arrival in Berlin');
  });

  it('shows the dispute as a visible branch once delivery is accepted', async () => {
    const user = userEvent.setup();
    const perform = vi.fn().mockResolvedValue(undefined);
    render(<StageList state={accepted} history={[]} perform={perform} />);
    const current = screen.getByRole('listitem', { current: 'step' });
    expect(current).toHaveTextContent('Two ways forward:');
    expect(
      within(current)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Forwarder dispatcher: Raise invoice', 'Shipper: Raise a dispute']);
    expect(current).toHaveTextContent(/Puts a settlement hold on payment/);
    await user.click(screen.getByRole('button', { name: 'Shipper: Raise a dispute' }));
    expect(perform).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'raiseDispute' }),
      'shipper',
    );
  });

  it('shows the hold, the evidence so far and the tiers still on offer during a dispute', () => {
    render(
      <StageList
        state={disputed}
        history={[...ACCEPT.map(([, c]) => c.type), 'raiseDispute', 'addEvidence']}
        perform={vi.fn()}
      />,
    );
    expect(screen.getByText('Settlement hold on.')).toBeInTheDocument();
    const current = screen.getByRole('listitem', { current: 'step' });
    expect(current).toHaveTextContent('Evidence added');
    expect(within(current).getByRole('list', { name: 'Evidence so far' })).toHaveTextContent(
      'E0Driver statement EV-01, a party’s own word, from the Carrier driver',
    );
    expect(
      within(current)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual([
      'Carrier driver: Add a statement',
      'Shipper: Add the consignee’s photos',
      'Forwarder dispatcher: Add the telematics door log',
    ]);
    expect(screen.getByText(/Blocked: financing cannot start/)).toBeInTheDocument();
  });

  it('renders extra content a parent puts into a stage', () => {
    render(
      <StageList
        state={inTransit}
        history={['confirmPickup']}
        perform={vi.fn()}
        slot={(s) => (s.id === 'pickup' ? <p>Extra for pickup</p> : null)}
      />,
    );
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Extra for pickup');
  });
});
