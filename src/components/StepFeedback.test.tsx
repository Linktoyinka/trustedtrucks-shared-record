import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AuditEvent } from '@/domain/chain';
import { appendEvent, buildChain } from '@/domain/chain';
import type { Command } from '@/domain/machine';
import { transition } from '@/domain/machine';
import { ROLES } from '@/domain/roles';
import type { RoleId } from '@/domain/roles';
import { SEED_EVENTS } from '@/domain/seed';
import type { ShipmentState } from '@/domain/state';
import { INITIAL_STATE } from '@/domain/state';
import { StepFeedback } from './StepFeedback';
import type { LastStep } from './useShipment';

function run(steps: [RoleId, Command][], from: ShipmentState = INITIAL_STATE): ShipmentState {
  return steps.reduce((s, [actor, cmd]) => {
    const t = transition(s, cmd, actor);
    if (!t.ok) throw new Error(t.message);
    return t.state;
  }, from);
}

let step: LastStep;
beforeAll(async () => {
  const before = run([
    ['driver', { type: 'confirmPickup' }],
    ['driver', { type: 'reportArrival' }],
    ['customs', { type: 'clearCustomsHold' }],
    ['driver', { type: 'uploadPod' }],
    ['shipper', { type: 'acceptDelivery' }],
  ]);
  const t = transition(before, { type: 'raiseInvoice' }, 'dispatcher');
  if (!t.ok) throw new Error(t.message);
  const r = ROLES.dispatcher;
  const chain: AuditEvent[] = await appendEvent(await buildChain(SEED_EVENTS), {
    at: t.state.clock,
    type: t.type,
    actor: 'dispatcher',
    person: r.person,
    capacity: r.capacity,
    summary: t.summary,
  });
  step = { action: 'raiseInvoice', actor: 'dispatcher', before, after: t.state, event: chain[3]! };
});

describe('StepFeedback', () => {
  it('shows the new audit event with who acted, in which capacity, and a short fingerprint', () => {
    render(<StepFeedback step={step} viewer="shipper" />);
    const box = screen.getByRole('group', { name: 'Result of this step' });
    expect(box).toHaveTextContent(
      'Event 4 recorded. Jonas Albrecht as Forwarder dispatcher, PT-2 · PT2MU, engaged by Spreewerk Spedition GmbH',
    );
    expect(box).toHaveTextContent(
      /Fingerprint [0-9a-f]{4} · [0-9a-f]{4} · [0-9a-f]{4} · [0-9a-f]{4}/,
    );
    expect(screen.getByRole('link', { name: 'See event 4 in the audit trail' })).toHaveAttribute(
      'href',
      '#event-4',
    );
  });

  it('says what changed for the party being viewed', () => {
    render(<StepFeedback step={step} viewer="factor" />);
    expect(
      screen.getByText(/The Factoring partner can now see the shipper, forwarder, agreement/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/can verify event/)).not.toBeInTheDocument();
  });

  it('says when the viewer can verify the event but not read it', () => {
    render(<StepFeedback step={step} viewer="customs" />);
    expect(
      screen.getByText('Nothing changes in what the Customs broker sees on the record.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The Customs broker can verify event 4 but not read what it says.'),
    ).toBeInTheDocument();
  });
});
