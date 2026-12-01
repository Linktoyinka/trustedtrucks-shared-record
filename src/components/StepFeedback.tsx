import { shortFingerprint } from '@/domain/chain';
import { changesFor, describeChanges } from '@/domain/changes';
import { eventVisibility } from '@/domain/policy';
import type { RoleId } from '@/domain/roles';
import { ROLES } from '@/domain/roles';
import type { LastStep } from './useShipment';
import styles from './StepFeedback.module.css';

/** The result of the step just taken, shown in the stage where it happened. */
export function StepFeedback({ step, viewer }: { step: LastStep; viewer: RoleId }) {
  const { event } = step;
  const actor = ROLES[step.actor];
  const readable = eventVisibility(event.type, viewer, step.after).visible;

  return (
    <div className={styles.feedback} role="group" aria-label="Result of this step">
      <p className={styles.event}>
        <strong>Event {event.seq} recorded.</strong> {actor.person} as {actor.role},{' '}
        <span className={styles.capacity}>{event.capacity}</span>
      </p>
      <p className={styles.print}>
        <span className="sr-only">Fingerprint </span>
        {shortFingerprint(event.hash)}
      </p>
      <p className={styles.change}>
        {describeChanges(viewer, changesFor(viewer, step.before, step.after))}
      </p>
      {!readable && (
        <p className={styles.sealed}>
          The {ROLES[viewer].role} can verify event {event.seq} but not read what it says.
        </p>
      )}
      <a className={styles.link} href={`#event-${event.seq}`}>
        See event {event.seq} in the audit trail
      </a>
    </div>
  );
}
