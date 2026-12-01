'use client';

import { useCallback } from 'react';
import type { AuditEvent } from '@/domain/chain';
import { changesFor, highlighted } from '@/domain/changes';
import { FIELD_IDS, visibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { STAGE_OF, complete } from '@/domain/stages';
import type { ShipmentState } from '@/domain/state';
import { AuditTimeline } from './AuditTimeline';
import { Intro } from './Intro';
import { PermissionMatrix } from './PermissionMatrix';
import { ProofCheck } from './ProofCheck';
import { RecordView } from './RecordView';
import { SeeItAs, tabId } from './SeeItAs';
import { StageList } from './StageList';
import { StepFeedback } from './StepFeedback';
import { useChainCheck } from './useChainCheck';
import { useShipment } from './useShipment';
import styles from './Workspace.module.css';

export function visibleSummary(role: RoleId, state: ShipmentState): string {
  const seen = FIELD_IDS.filter((f) => visibility(f, role, state).visible).length;
  return `${seen} of ${FIELD_IDS.length} fields visible.`;
}

export function Workspace({ seedChain }: { seedChain: AuditEvent[] }) {
  const { store, view, perform, reset } = useShipment(seedChain);
  const { viewer, state, lastStep } = store;
  const highlight = lastStep
    ? highlighted(changesFor(viewer, lastStep.before, lastStep.after))
    : [];

  const check = useChainCheck(store.chain);
  const { clear } = check;
  const restart = useCallback(() => {
    clear();
    reset();
  }, [clear, reset]);

  const onView = useCallback(
    (next: RoleId) => view(next, visibleSummary(next, state)),
    [view, state],
  );

  return (
    <>
      <Intro />

      <div className={styles.work}>
        <div className={styles.see}>
          <SeeItAs
            viewer={viewer}
            onChange={onView}
            visible={visibleSummary(viewer, state)}
            panelId="record-panel"
          />
        </div>
        <div className={styles.flow}>
          <StageList
            state={state}
            history={store.history}
            perform={perform}
            slot={(stage) =>
              lastStep && STAGE_OF[lastStep.action] === stage.id ? (
                <StepFeedback step={lastStep} viewer={viewer} />
              ) : null
            }
          />
          <ProofCheck
            done={complete(state)}
            count={store.chain.length}
            tampered={check.tampered}
            checking={check.checking}
            result={check.result}
            onVerify={() => void check.verify()}
            onTamper={check.toggleTamper}
            onRestart={restart}
          />
        </div>
        <div
          id="record-panel"
          role="tabpanel"
          aria-labelledby={tabId(viewer)}
          className={styles.record}
        >
          <RecordView
            role={viewer}
            state={state}
            highlight={highlight}
            highlightKey={lastStep?.event.seq ?? 0}
          />
        </div>
      </div>

      <AuditTimeline
        role={viewer}
        state={state}
        chain={check.shown}
        lastSeq={lastStep?.event.seq ?? null}
        result={check.result}
      />

      <PermissionMatrix role={viewer} state={state} />

      <p className="sr-only" role="status" aria-live="polite" data-testid="announcer">
        {store.announcement}
      </p>
    </>
  );
}
