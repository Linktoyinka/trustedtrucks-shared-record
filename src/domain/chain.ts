import type { EventType } from './machine';
import type { RoleId } from './roles';

/**
 * An append-only audit trail where each event's fingerprint is the SHA-256
 * of the previous fingerprint plus the event's own canonical content. Change
 * any earlier event and every fingerprint after it stops matching.
 *
 * Illustrative only: this runs in the browser with Web Crypto and is not an
 * anchoring to any ledger.
 */

export interface AuditEventBody {
  seq: number;
  at: string;
  type: EventType;
  actor: RoleId;
  person: string;
  capacity: string;
  summary: string;
}

export interface AuditEvent extends AuditEventBody {
  prev: string;
  hash: string;
}

export const GENESIS = '0'.repeat(64);

/** JSON with keys in a fixed order, so the same event always hashes the same. */
export function canonical(body: AuditEventBody): string {
  const ordered: AuditEventBody = {
    seq: body.seq,
    at: body.at,
    type: body.type,
    actor: body.actor,
    person: body.person,
    capacity: body.capacity,
    summary: body.summary,
  };
  return JSON.stringify(ordered);
}

const toHex = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return toHex(digest);
}

export function fingerprint(body: AuditEventBody, prev: string): Promise<string> {
  return sha256(`${prev}\n${canonical(body)}`);
}

export async function appendEvent(
  chain: readonly AuditEvent[],
  body: Omit<AuditEventBody, 'seq'>,
): Promise<AuditEvent[]> {
  const prev = chain.at(-1)?.hash ?? GENESIS;
  const full: AuditEventBody = { ...body, seq: chain.length + 1 };
  const hash = await fingerprint(full, prev);
  return [...chain, { ...full, prev, hash }];
}

export async function buildChain(bodies: Omit<AuditEventBody, 'seq'>[]): Promise<AuditEvent[]> {
  let chain: AuditEvent[] = [];
  for (const body of bodies) chain = await appendEvent(chain, body);
  return chain;
}

export type ChainCheck =
  | { intact: true; count: number }
  | { intact: false; count: number; brokenAt: number; reason: 'link' | 'content' };

/**
 * Recomputes every fingerprint from the start. Reports the first event
 * whose link to its predecessor or whose own content no longer matches.
 */
export async function verifyChain(chain: readonly AuditEvent[]): Promise<ChainCheck> {
  let prev = GENESIS;
  for (const [i, event] of chain.entries()) {
    if (event.prev !== prev) {
      return { intact: false, count: chain.length, brokenAt: i + 1, reason: 'link' };
    }
    // canonical() reads only the event's own fields, so prev and hash are ignored here.
    if ((await fingerprint(event, prev)) !== event.hash) {
      return { intact: false, count: chain.length, brokenAt: i + 1, reason: 'content' };
    }
    prev = event.hash;
  }
  return { intact: true, count: chain.length };
}

/** "f7d0 · e21a · 84bc · 1d6f": the first 16 hex characters, grouped. */
export function shortFingerprint(hash: string): string {
  return (hash.slice(0, 16).match(/.{4}/g) ?? []).join(' · ');
}
