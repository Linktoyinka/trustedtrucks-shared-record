'use client';

import { useCallback, useReducer, useRef } from 'react';
import type { AuditEvent } from '@/domain/chain';
import { appendEvent } from '@/domain/chain';
import { changesFor, describeChanges } from '@/domain/changes';
import { eligibility } from '@/domain/eligibility';
import type { Command } from '@/domain/machine';
import { transition } from '@/domain/machine';
import type { ActionId } from '@/domain/policy';
import { ACTIONS } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { INITIAL_STATE } from '@/domain/state';

/** The last step taken, kept so its result can be shown where it happened. */
export interface LastStep {
  action: ActionId;
  actor: RoleId;
  before: ShipmentState;
  after: ShipmentState;
  event: AuditEvent;
}

export interface Store {
  /** The party whose eyes the record is shown through. Viewing never acts. */
  viewer: RoleId;
  state: ShipmentState;
  chain: AuditEvent[];
  /** Actions taken so far, in order. */
  history: ActionId[];
  lastStep: LastStep | null;
  /** Polite live-region text after a switch or an action. */
  announcement: string;
}

type Msg =
  | { type: 'view'; viewer: RoleId; announcement: string }
  | { type: 'applied'; step: LastStep; chain: AuditEvent[]; announcement: string }
  | { type: 'refused'; announcement: string }
  | { type: 'reset'; chain: AuditEvent[] };

function reducer(store: Store, msg: Msg): Store {
  switch (msg.type) {
    case 'view':
      return { ...store, viewer: msg.viewer, announcement: msg.announcement };
    case 'applied':
      return {
        ...store,
        state: msg.step.after,
        chain: msg.chain,
        history: [...store.history, msg.step.action],
        lastStep: msg.step,
        announcement: msg.announcement,
      };
    case 'refused':
      return { ...store, announcement: msg.announcement };
    case 'reset':
      return {
        ...store,
        state: INITIAL_STATE,
        chain: msg.chain,
        history: [],
        lastStep: null,
        announcement: 'Started again from the confirmed transport order.',
      };
  }
}

export function useShipment(seedChain: AuditEvent[], initialViewer: RoleId = 'shipper') {
  const [store, dispatch] = useReducer(reducer, {
    viewer: initialViewer,
    state: INITIAL_STATE,
    chain: seedChain,
    history: [],
    lastStep: null,
    announcement: '',
  });

  // The latest store, read by async perform() so two quick clicks never
  // hash against the same predecessor.
  const latest = useRef(store);
  latest.current = store;
  const queue = useRef<Promise<void>>(Promise.resolve());

  const view = useCallback((viewer: RoleId, summary: string) => {
    dispatch({
      type: 'view',
      viewer,
      announcement: `Viewing as ${ROLES[viewer].role}. ${summary}`,
    });
  }, []);

  /** One action, one acting capacity: the caller names the actor; viewing never decides it. */
  const perform = useCallback((cmd: Command, actor: RoleId): Promise<void> => {
    const run = async () => {
      const { state, chain } = latest.current;
      const e = eligibility(actor, cmd.type, state);
      if (e.status !== 'allowed') {
        dispatch({ type: 'refused', announcement: `${ACTIONS[cmd.type].label}: ${e.message}` });
        return;
      }
      const t = transition(state, cmd, actor);
      if (!t.ok) {
        dispatch({ type: 'refused', announcement: `${ACTIONS[cmd.type].label}: ${t.message}` });
        return;
      }
      const r = ROLES[actor];
      const next = await appendEvent(chain, {
        at: t.state.clock,
        type: t.type,
        actor,
        person: r.person,
        capacity: r.capacity,
        summary: t.summary,
      });
      const event = next[next.length - 1]!;
      const viewer = latest.current.viewer;
      const change = describeChanges(viewer, changesFor(viewer, state, t.state));
      latest.current = {
        ...latest.current,
        state: t.state,
        chain: next,
        history: [...latest.current.history, cmd.type],
      };
      dispatch({
        type: 'applied',
        step: { action: cmd.type, actor, before: state, after: t.state, event },
        chain: next,
        announcement: `${t.summary} Event ${event.seq} recorded for ${r.role}, ${r.person}. ${change}`,
      });
    };
    queue.current = queue.current.then(run, run);
    return queue.current;
  }, []);

  const reset = useCallback(() => {
    latest.current = {
      ...latest.current,
      state: INITIAL_STATE,
      chain: seedChain,
      history: [],
      lastStep: null,
    };
    dispatch({ type: 'reset', chain: seedChain });
  }, [seedChain]);

  return { store, view, perform, reset };
}
