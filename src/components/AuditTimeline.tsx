'use client';

import { useId, useState } from 'react';
import type { AuditEvent, ChainCheck } from '@/domain/chain';
import { shortFingerprint } from '@/domain/chain';
import type { EventType } from '@/domain/machine';
import { EVENT_TYPE_LABEL, EVENT_TYPES } from '@/domain/machine';
import { eventVisibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLE_IDS, ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { formatStamp } from '@/lib/time';
import { Icon } from './Icon';
import { chainMessage } from './ProofCheck';
import styles from './AuditTimeline.module.css';

interface Props {
  role: RoleId;
  state: ShipmentState;
  chain: AuditEvent[];
  lastSeq: number | null;
  /** The latest verification of this chain, if it still applies. */
  result: ChainCheck | null;
}

export function AuditTimeline({ role, state, chain, lastSeq, result }: Props) {
  const [actor, setActor] = useState<RoleId | 'all'>('all');
  const [type, setType] = useState<EventType | 'all'>('all');
  const id = useId();

  const events = chain
    .filter((e) => (actor === 'all' || e.actor === actor) && (type === 'all' || e.type === type))
    .slice()
    .reverse();

  return (
    <section className={styles.audit} aria-labelledby="audit-heading">
      <h2 id="audit-heading" className={styles.title}>
        Proof: the audit trail
      </h2>
      <p className={styles.lede}>
        Every step adds an event saying who acted, in which capacity and when, sealed with a
        fingerprint that covers the event before it.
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
      </div>

      <p className={styles.result} data-intact={result?.intact}>
        {result !== null && <Icon name={result.intact ? 'shield' : 'broken'} />}
        <span className={result === null ? styles.idle : undefined}>
          {chainMessage(result, chain.length)}{' '}
          <a href="#check-heading">Verify it or tamper with it</a>
        </span>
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
