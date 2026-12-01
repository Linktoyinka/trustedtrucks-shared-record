'use client';

import type { ChainCheck } from '@/domain/chain';
import { Icon } from './Icon';
import { TAMPER } from './useChainCheck';
import styles from './ProofCheck.module.css';

interface Props {
  done: boolean;
  count: number;
  tampered: boolean;
  checking: boolean;
  result: ChainCheck | null;
  onVerify: () => void;
  onTamper: () => void;
  onRestart: () => void;
}

export function chainMessage(result: ChainCheck | null, count: number): string {
  if (result === null) return `${count} events on the chain. Not verified since the last change.`;
  if (result.intact) {
    return `Chain intact: ${result.count} of ${result.count} fingerprints recomputed and matched.`;
  }
  return `Chain broken at event ${result.brokenAt}: ${
    result.reason === 'content'
      ? 'its content no longer matches its fingerprint.'
      : 'it no longer links to the fingerprint before it.'
  } Every later fingerprint depends on it.`;
}

/** The end of the stage list: check the proof, try to break it, or start again. */
export function ProofCheck(p: Props) {
  return (
    <section
      className={styles.check}
      aria-labelledby="check-heading"
      data-done={p.done || undefined}
    >
      <h2 id="check-heading" className={styles.title} tabIndex={-1}>
        {p.done ? 'Financed. Now check the proof.' : 'Check the proof at any point'}
      </h2>
      <p className={styles.lede}>
        Every step is an event whose fingerprint covers the one before it. Verifying recomputes all
        of them in this browser. Tampering changes {TAMPER.from} to {TAMPER.to} in event{' '}
        {TAMPER.seq} without re-hashing it.
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.verify} onClick={p.onVerify} disabled={p.checking}>
          <Icon name="shield" /> Verify the chain
        </button>
        <button
          type="button"
          className={styles.tamper}
          aria-pressed={p.tampered}
          onClick={p.onTamper}
        >
          {p.tampered ? 'Undo the tampering' : `Tamper with event ${TAMPER.seq}`}
        </button>
        <button type="button" className={styles.restart} onClick={p.onRestart}>
          Start again
        </button>
      </div>
      <p className={styles.result} role="status" data-intact={p.result?.intact}>
        {p.result !== null && <Icon name={p.result.intact ? 'shield' : 'broken'} />}
        <span>{chainMessage(p.result, p.count)}</span>
      </p>
    </section>
  );
}
