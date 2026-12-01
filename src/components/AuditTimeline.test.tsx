import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import type { AuditEvent } from '@/domain/chain';
import { appendEvent, buildChain, verifyChain } from '@/domain/chain';
import { SEED_EVENTS } from '@/domain/seed';
import { INITIAL_STATE } from '@/domain/state';
import { AuditTimeline, tamper } from './AuditTimeline';

let chain: AuditEvent[];
beforeAll(async () => {
  chain = await appendEvent(await buildChain(SEED_EVENTS), {
    at: '2026-12-02T06:52:00+01:00',
    type: 'movement',
    actor: 'driver',
    person: 'Piotr Nowak',
    capacity: 'PT-2 · PT2MU, engaged by Maasdelta Transport B.V.',
    summary: 'Pickup confirmed at ECT Delta, Maasvlakte.',
  });
});

const items = () => within(screen.getByRole('list')).getAllByRole('listitem');

describe('AuditTimeline', () => {
  it('lists events newest first with who, capacity, time and fingerprint', () => {
    render(<AuditTimeline role="shipper" state={INITIAL_STATE} chain={chain} lastSeq={4} />);
    const first = items()[0]!;
    expect(first).toHaveTextContent('#04');
    expect(first).toHaveTextContent('2 Dec 2026, 06:52 CET');
    expect(first).toHaveTextContent('Piotr Nowak · Carrier driver · PT-2 · PT2MU');
    expect(first).toHaveTextContent(chain[3]!.hash.slice(0, 4));
  });

  it('filters by acting capacity and by event type', async () => {
    const user = userEvent.setup();
    render(<AuditTimeline role="shipper" state={INITIAL_STATE} chain={chain} lastSeq={null} />);
    await user.selectOptions(screen.getByLabelText('Acted as'), 'dispatcher');
    expect(items()).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText('Event type'), 'customs');
    expect(items()).toHaveLength(1);
    expect(screen.getByText(/Showing 1 of 4 events/)).toBeInTheDocument();
  });

  it('withholds summaries outside the capacity’s purpose but keeps the fingerprint', () => {
    render(<AuditTimeline role="customs" state={INITIAL_STATE} chain={chain} lastSeq={null} />);
    const decision = items().find((li) => li.textContent?.includes('#01'))!;
    expect(decision).toHaveTextContent('Summary withheld from Customs broker.');
    expect(decision).not.toHaveTextContent('€1,486.20');
    expect(decision).toHaveTextContent(chain[0]!.hash.slice(0, 4));
  });

  it('verifies the chain, then reports the break after a local edit', async () => {
    const user = userEvent.setup();
    render(<AuditTimeline role="shipper" state={INITIAL_STATE} chain={chain} lastSeq={null} />);

    await user.click(screen.getByRole('button', { name: /Verify chain/ }));
    expect(await screen.findByText(/Chain intact: 4 of 4 fingerprints/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit event 1 in this browser' }));
    expect(screen.getByText(/Not verified since the last change/)).toBeInTheDocument();
    expect(screen.getByText(/€1,186.20/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Verify chain/ }));
    expect(await screen.findByText(/Chain broken at event 1/)).toBeInTheDocument();
    expect(screen.getByText('Fingerprint mismatch')).toBeInTheDocument();
  });

  it('only changes the summary when tampering', async () => {
    const edited = tamper(chain);
    expect(edited[0]!.hash).toBe(chain[0]!.hash);
    expect(await verifyChain(edited)).toMatchObject({ intact: false, brokenAt: 1 });
  });
});
