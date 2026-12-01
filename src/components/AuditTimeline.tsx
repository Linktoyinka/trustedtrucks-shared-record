'use client';

import { useId, useMemo, useState } from 'react';
import type { AuditEvent, ChainCheck } from '@/domain/chain';
import { shortFingerprint, verifyChain } from '@/domain/chain';
import type { EventType } from '@/domain/machine';
import { EVENT_TYPE_LABEL, EVENT_TYPES } from '@/domain/machine';
import { eventVisibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { formatStamp } from '@/lib/time';
import { Icon } from './Icon';
import styles from './AuditTimeline.module.css';

interface Props {
  role: RoleId;
  state: ShipmentState;
  chain: AuditEvent[];
  lastSeq: number | null;
}

/** The local edit used to show what verification catches. Never hashed. */
const TAMPER = { seq: 1, from: '€1,486.20', to: '€1,186.20' };

export function tamper(chain: AuditEvent[]): AuditEvent[] {
  return chain.map((e) =>
    e.seq === TAMPER.seq ? { ...e, summary: e.summary.replace(TAMPER.from, TAMPER.to) } : e,
  );
}

export function AuditTimeline({ role, state, chain, lastSeq }: Props) {
  const [actor, setActor] = useState<RoleId | 'all'>('all');
  const [type, setType] = useState<EventType | 'all'>('all');
  const [tampered, setTampered] = useState(false);
  const [check, setCheck] = useState<{ key: string; result: ChainCheck } | null>(null);
  const [checking, setChecking] = useState(false);
  const id = useId();

  const shown = useMemo(() => (tampered ? tamper(chain) : chain), [chain, tampered]);
  const checkKey = `${chain.length}-${tampered}`;
  const result = check?.key === checkKey ? check.result : null;

  const events = shown
    .filter((e) => (actor === 'all' || e.actor === actor) && (type === 'all' || e.type === type))
    .slice()
    .reverse();

  const verify = async () => {
    setChecking(true);
    const r = await verifyChain(shown);
    setCheck({ key: checkKey, result: r });
    setChecking(false);
  };

  return (
    <section className={styles.audit} aria-labelledby="audit-heading">
      <p className={styles.eyebrow}>
        <span>03</span> / Audit trail
      </p>
      <h2 id="audit-heading" className={styles.title}>
        Context after every action.
      </h2>
      <p className={styles.lede}>
        Each event records who acted, in which capacity and when. Its fingerprint is a SHA-256 of
        the event and the previous fingerprint, so the events form a chain. Summaries follow the
        same policy as the record; fingerprints are never withheld, so any capacity can verify the
        whole chain. Computed in this browser, not anchored anywhere.
      </p>

      <div className={styles.controls}>
        <div className={styles.filter}>
          <label htmlFor={`${id}-actor`}>Acted as</label>
          <select
            id={`${id}-actor`}
            value={actor}
            onChange={(e) => setActor(e.target.value as RoleId | 'all')}
          >
            <option value="all">Every capacity</option>
            {ROLE_IDS.map((r) => (
              <option key={r} value={r}>
                {ROLES[r].role}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.filter}>
          <label htmlFor={`${id}-type`}>Event type</label>
          <select
            id={`${id}-type`}
            value={type}
            onChange={(e) => setType(e.target.value as EventType | 'all')}
          >
            <option value="all">Every type</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {EVENT_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.verifyBox}>
          <button
            type="button"
            className={styles.verify}
            onClick={() => void verify()}
            disabled={checking}
          >
            <Icon name="shield" /> Verify chain
          </button>
          <button
            type="button"
            className={styles.tamper}
            aria-pressed={tampered}
            onClick={() => setTampered((t) => !t)}
          >
            {tampered ? 'Undo the edit to event 1' : 'Edit event 1 in this browser'}
          </button>
        </div>
      </div>

      <p className={styles.result} role="status" data-intact={result?.intact}>
        {result === null ? (
          <span className={styles.idle}>
            {chain.length} events on the chain. Not verified since the last change.
          </span>
        ) : result.intact ? (
          <>
            <Icon name="shield" /> Chain intact: {result.count} of {result.count} fingerprints
            recomputed and matched.
          </>
        ) : (
          <>
            <Icon name="broken" /> Chain broken at event {result.brokenAt}:{' '}
            {result.reason === 'content'
              ? 'its content no longer matches its fingerprint.'
              : 'it no longer links to the fingerprint before it.'}{' '}
            Every later fingerprint depends on it.
          </>
        )}
      </p>

      <p className={styles.count}>
        Showing {events.length} of {chain.length} events, newest first.
      </p>

      <ol className={styles.list}>
        {events.map((e) => {
          const v = eventVisibility(e.type, role, state);
          const broken = result && !result.intact && result.brokenAt === e.seq;
          const r = ROLES[e.actor];
          return (
            <li
              key={e.seq}
              id={`event-${e.seq}`}
              className={styles.event}
              data-new={e.seq === lastSeq || undefined}
              data-broken={broken || undefined}
            >
              <div className={styles.when}>
                <span className={styles.seq}>#{String(e.seq).padStart(2, '0')}</span>
                <time dateTime={e.at}>{formatStamp(e.at)}</time>
              </div>
              <div className={styles.body}>
                <p className={styles.type}>{EVENT_TYPE_LABEL[e.type]}</p>
                {v.visible ? (
                  <p className={styles.summary}>{e.summary}</p>
                ) : (
                  <p className={styles.withheld}>
                    <Icon name="eyeOff" size={16} /> Summary withheld from {ROLES[role].role}.{' '}
                    {v.reason}
                  </p>
                )}
                <p className={styles.who}>
                  {r.person} · {r.role} · {e.capacity}
                </p>
              </div>
              <div className={styles.print}>
                <span className={styles.hash} title={e.hash}>
                  <span className="sr-only">Fingerprint </span>
                  {shortFingerprint(e.hash)}
                </span>
                <span className={styles.prev}>
                  prev {e.seq === 1 ? 'genesis' : shortFingerprint(e.prev).slice(0, 11)}
                </span>
                {broken && <span className={styles.mismatch}>Fingerprint mismatch</span>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
