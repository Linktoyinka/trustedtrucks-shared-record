import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuditEvent } from '@/domain/chain';
import { buildChain, verifyChain } from '@/domain/chain';
import { SEED_EVENTS } from '@/domain/seed';
import { ProofCheck, chainMessage } from './ProofCheck';
import { tamper, useChainCheck } from './useChainCheck';

let seed: AuditEvent[];
beforeAll(async () => {
  seed = await buildChain(SEED_EVENTS);
});

const noop = () => {};

describe('ProofCheck', () => {
  it('offers verify, tamper and start again, and says when the shipment is done', async () => {
    const user = userEvent.setup();
    const onVerify = vi.fn();
    const onTamper = vi.fn();
    const onRestart = vi.fn();
    const { rerender } = render(
      <ProofCheck
        done={false}
        count={3}
        tampered={false}
        checking={false}
        result={null}
        onVerify={onVerify}
        onTamper={onTamper}
        onRestart={onRestart}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Check the proof at any point' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verify the chain' }));
    await user.click(screen.getByRole('button', { name: 'Tamper with event 1' }));
    await user.click(screen.getByRole('button', { name: 'Start again' }));
    expect([onVerify, onTamper, onRestart].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);

    rerender(
      <ProofCheck
        done
        count={10}
        tampered
        checking={false}
        result={{ intact: true, count: 10 }}
        onVerify={noop}
        onTamper={noop}
        onRestart={noop}
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'Financed. Now check the proof.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo the tampering' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Chain intact: 10 of 10 fingerprints recomputed and matched.',
    );
  });

  it('words every verification result', () => {
    expect(chainMessage(null, 3)).toBe(
      '3 events on the chain. Not verified since the last change.',
    );
    expect(chainMessage({ intact: false, count: 4, brokenAt: 2, reason: 'link' }, 4)).toBe(
      'Chain broken at event 2: it no longer links to the fingerprint before it. Every later fingerprint depends on it.',
    );
  });
});

describe('useChainCheck', () => {
  it('verifies, catches the local edit, and forgets results when the chain changes', async () => {
    const { result } = renderHook(() => useChainCheck(seed));
    await act(() => result.current.verify());
    expect(result.current.result).toEqual({ intact: true, count: 3 });

    act(() => result.current.toggleTamper());
    expect(result.current.result).toBeNull();
    expect(result.current.shown[0]!.summary).toContain('€1,186.20');
    await act(() => result.current.verify());
    expect(result.current.result).toMatchObject({ intact: false, brokenAt: 1, reason: 'content' });

    act(() => result.current.clear());
    expect(result.current.tampered).toBe(false);
    expect(result.current.result).toBeNull();
  });

  it('only changes the summary when tampering', async () => {
    const edited = tamper(seed);
    expect(edited[0]!.hash).toBe(seed[0]!.hash);
    expect(await verifyChain(edited)).toMatchObject({ intact: false, brokenAt: 1 });
  });
});
