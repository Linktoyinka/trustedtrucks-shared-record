'use client';

import { useCallback, useMemo, useState } from 'react';
import type { AuditEvent, ChainCheck } from '@/domain/chain';
import { verifyChain } from '@/domain/chain';

/** The local edit used to show what verification catches. Never hashed. */
export const TAMPER = { seq: 1, from: '€1,486.20', to: '€1,186.20' } as const;

export function tamper(chain: readonly AuditEvent[]): AuditEvent[] {
  return chain.map((e) =>
    e.seq === TAMPER.seq ? { ...e, summary: e.summary.replace(TAMPER.from, TAMPER.to) } : e,
  );
}

/**
 * Verification state shared by the completion block and the audit trail:
 * the chain as shown (possibly edited in this browser) and the last result,
 * which is dropped as soon as the chain or the edit changes.
 */
export function useChainCheck(chain: AuditEvent[]) {
  const [tampered, setTampered] = useState(false);
  const [check, setCheck] = useState<{ key: string; result: ChainCheck } | null>(null);
  const [checking, setChecking] = useState(false);

  const shown = useMemo(() => (tampered ? tamper(chain) : chain), [chain, tampered]);
  const key = `${chain.length}-${chain.at(-1)?.hash ?? ''}-${tampered}`;
  const result = check?.key === key ? check.result : null;

  const verify = useCallback(async () => {
    setChecking(true);
    const r = await verifyChain(shown);
    setCheck({ key, result: r });
    setChecking(false);
  }, [shown, key]);

  const toggleTamper = useCallback(() => setTampered((t) => !t), []);
  const clear = useCallback(() => {
    setTampered(false);
    setCheck(null);
  }, []);

  return { shown, tampered, result, checking, verify, toggleTamper, clear };
}

export type ChainCheckState = ReturnType<typeof useChainCheck>;
