// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AuditEventBody } from './chain';
import {
  GENESIS,
  appendEvent,
  buildChain,
  canonical,
  sha256,
  shortFingerprint,
  verifyChain,
} from './chain';
import { SEED_EVENTS } from './seed';

const body = (summary: string): Omit<AuditEventBody, 'seq'> => ({
  at: '2026-12-02T06:52:00+01:00',
  type: 'movement',
  actor: 'driver',
  person: 'Piotr Nowak',
  capacity: 'PT-2 · PT2MU, engaged by Maasdelta Transport B.V.',
  summary,
});

describe('sha256', () => {
  it('matches the Node reference implementation', async () => {
    const text = 'TT/00241 · Rotterdam → Berlin';
    expect(await sha256(text)).toBe(createHash('sha256').update(text).digest('hex'));
  });
});

describe('hash chain', () => {
  it('links the first event to the genesis value and each next event to its predecessor', async () => {
    const chain = await buildChain([body('one'), body('two'), body('three')]);
    expect(chain.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(chain[0]?.prev).toBe(GENESIS);
    expect(chain[1]?.prev).toBe(chain[0]?.hash);
    expect(chain[2]?.prev).toBe(chain[1]?.hash);
    expect(chain[0]?.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('hashes the previous fingerprint plus the canonical event', async () => {
    const [first] = await buildChain([body('one')]);
    const expected = createHash('sha256')
      .update(`${GENESIS}\n${canonical(first!)}`)
      .digest('hex');
    expect(first?.hash).toBe(expected);
  });

  it('is deterministic for the same events', async () => {
    const a = await buildChain([body('one'), body('two')]);
    const b = await buildChain([body('one'), body('two')]);
    expect(a).toEqual(b);
  });

  it('verifies an intact chain', async () => {
    const chain = await appendEvent(await buildChain(SEED_EVENTS), body('Pickup confirmed'));
    expect(await verifyChain(chain)).toEqual({ intact: true, count: SEED_EVENTS.length + 1 });
    expect(await verifyChain([])).toEqual({ intact: true, count: 0 });
  });

  it('reports a tampered event as broken at that event', async () => {
    const chain = await buildChain([body('one'), body('two'), body('three')]);
    const tampered = chain.map((e) => (e.seq === 2 ? { ...e, summary: 'two, edited later' } : e));
    expect(await verifyChain(tampered)).toEqual({
      intact: false,
      count: 3,
      brokenAt: 2,
      reason: 'content',
    });
  });

  it('reports a re-hashed tampered event as a broken link on the next event', async () => {
    const chain = await buildChain([body('one'), body('two'), body('three')]);
    const forged = await appendEvent(chain.slice(0, 1), body('two, forged'));
    const spliced = [...forged, chain[2]!];
    expect(await verifyChain(spliced)).toMatchObject({
      intact: false,
      brokenAt: 3,
      reason: 'link',
    });
  });

  it('reports a removed event', async () => {
    const chain = await buildChain([body('one'), body('two'), body('three')]);
    const result = await verifyChain([chain[0]!, chain[2]!]);
    expect(result).toMatchObject({ intact: false, brokenAt: 2, reason: 'link' });
  });

  it('shows a short grouped fingerprint', () => {
    expect(shortFingerprint('f7d0e21a84bc1d6f9a027ce4b1d83f60')).toBe('f7d0 · e21a · 84bc · 1d6f');
  });
});
