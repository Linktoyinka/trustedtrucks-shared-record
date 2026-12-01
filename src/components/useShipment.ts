'use client';

import { useCallback, useReducer, useRef } from 'react';
import type { AuditEvent } from '@/domain/chain';
import { appendEvent } from '@/domain/chain';
import { eligibility } from '@/domain/eligibility';
import type { Command } from '@/domain/machine';
import { transition } from '@/domain/machine';
import { ACTIONS } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { INITIAL_STATE } from '@/domain/state';

export interface Store {
  role: RoleId;
  state: ShipmentState;
  chain: AuditEvent[];
  /** Polite live-region text after a switch or an action. */
  announcement: string;
  /** Sequence number of the event the last action appended. */
  lastSeq: number | null;
}

type Msg =
  | { type: 'switch'; role: RoleId; announcement: string }
  | { type: 'applied'; state: ShipmentState; chain: AuditEvent[]; announcement: string }
  | { type: 'refused'; announcement: string }
  | { type: 'reset'; chain: AuditEvent[] };

function reducer(store: Store, msg: Msg): Store {
  switch (msg.type) {
    case 'switch':
      return { ...store, role: msg.role, announcement: msg.announcement };
    case 'applied':
      return {
        ...store,
        state: msg.state,
        chain: msg.chain,
        announcement: msg.announcement,
        lastSeq: msg.chain.at(-1)?.seq ?? null,
      };
    case 'refused':
      return { ...store, announcement: msg.announcement };
    case 'reset':
      return {
        ...store,
        state: INITIAL_STATE,
        chain: msg.chain,
        lastSeq: null,
        announcement: 'Scenario reset to the confirmed transport order.',
      };
  }
}

export function useShipment(seedChain: AuditEvent[], initialRole: RoleId = 'shipper') {
  const [store, dispatch] = useReducer(reducer, {
    role: initialRole,
    state: INITIAL_STATE,
    chain: seedChain,
    announcement: '',
    lastSeq: null,
  });

  // The latest store, read by async perform() so two quick clicks never
  // hash against the same predecessor.
  const latest = useRef(store);
  latest.current = store;
  const queue = useRef<Promise<void>>(Promise.resolve());

  const switchRole = useCallback((role: RoleId, summary: string) => {
    const r = ROLES[role];
    dispatch({
      type: 'switch',
      role,
      announcement: `Acting as ${r.role}, ${r.company}, ${r.tier}. ${summary}`,
    });
  }, []);

  const perform = useCallback((cmd: Command): Promise<void> => {
    const run = async () => {
      const { role, state, chain } = latest.current;
      const e = eligibility(role, cmd.type, state);
      if (e.status !== 'allowed') {
        dispatch({ type: 'refused', announcement: `${ACTIONS[cmd.type].label}: ${e.message}` });
        return;
      }
      const t = transition(state, cmd, role);
      if (!t.ok) {
        dispatch({ type: 'refused', announcement: `${ACTIONS[cmd.type].label}: ${t.message}` });
        return;
      }
      const r = ROLES[role];
      const next = await appendEvent(chain, {
        at: t.state.clock,
        type: t.type,
        actor: role,
        person: r.person,
        capacity: r.capacity,
        summary: t.summary,
      });
      latest.current = { ...latest.current, state: t.state, chain: next };
      dispatch({
        type: 'applied',
        state: t.state,
        chain: next,
        announcement: `${t.summary} Event ${next.length} added to the audit trail.`,
      });
    };
    queue.current = queue.current.then(run, run);
    return queue.current;
  }, []);

  const reset = useCallback(() => {
    latest.current = { ...latest.current, state: INITIAL_STATE, chain: seedChain };
    dispatch({ type: 'reset', chain: seedChain });
  }, [seedChain]);

  return { store, switchRole, perform, reset };
}
