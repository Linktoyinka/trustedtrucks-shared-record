'use client';

import { useCallback } from 'react';
import type { AuditEvent } from '@/domain/chain';
import { FIELD_IDS, visibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import type { ShipmentState } from '@/domain/state';
import { ActionPanel } from './ActionPanel';
import { AuditTimeline } from './AuditTimeline';
import { CaseState, NextActions } from './CaseState';
import { Journey } from './Journey';
import { PermissionMatrix } from './PermissionMatrix';
import { RecordView } from './RecordView';
import { RoleSwitcher } from './RoleSwitcher';
import { useShipment } from './useShipment';
import styles from './Workspace.module.css';

export function visibleSummary(role: RoleId, state: ShipmentState): string {
  const seen = FIELD_IDS.filter((f) => visibility(f, role, state).visible).length;
  const withheld = FIELD_IDS.length - seen;
  return `${seen} of ${FIELD_IDS.length} fields visible to this capacity, ${withheld} withheld.`;
}

export function Workspace({ seedChain }: { seedChain: AuditEvent[] }) {
  const { store, switchRole, perform, reset } = useShipment(seedChain);
  const { role, state } = store;

  const onSwitch = useCallback(
    (next: RoleId) => switchRole(next, visibleSummary(next, state)),
    [switchRole, state],
  );

  return (
    <>
      <div className={styles.intro}>
        <div>
          <p className={styles.eyebrow}>
            <span>01</span> / Shared shipment record
          </p>
          <h1 className={styles.headline}>
            One shipment.
            <br />
            Every side.
          </h1>
        </div>
        <p className={styles.lede}>
          The same record of a Rotterdam to Berlin road shipment, seen through each acting capacity.
          Shared context follows permissions: switch the capacity and watch what each party can see
          and do.
        </p>
      </div>

      <Journey state={state} />

      <RoleSwitcher role={role} onChange={onSwitch} visibleSummary={visibleSummary(role, state)} />

      <div className={styles.main}>
        <RecordView role={role} state={state} />
        <aside className={styles.side}>
          <CaseState state={state} />
          <ActionPanel role={role} state={state} perform={perform} />
          <NextActions state={state} role={role} onSwitch={onSwitch} />
          <button type="button" className={styles.reset} onClick={reset}>
            Reset the scenario
          </button>
        </aside>
      </div>

      <PermissionMatrix role={role} state={state} />

      <AuditTimeline role={role} state={state} chain={store.chain} lastSeq={store.lastSeq} />

      <p className="sr-only" role="status" aria-live="polite" data-testid="announcer">
        {store.announcement}
      </p>
    </>
  );
}
