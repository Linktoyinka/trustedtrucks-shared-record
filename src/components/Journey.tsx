import { SHIPMENT } from '@/domain/shipment';
import type { ShipmentState } from '@/domain/state';
import { settlementHold } from '@/domain/state';
import { Icon } from './Icon';
import styles from './Journey.module.css';

interface Milestone {
  label: string;
  done: boolean;
}

export function milestones(s: ShipmentState): Milestone[] {
  return [
    { label: 'Order confirmed', done: true },
    { label: 'Collected', done: s.movement !== 'confirmed' },
    { label: 'Arrived', done: s.movement === 'arrived' || s.movement === 'delivered' },
    { label: 'Customs released', done: s.customs === 'released' },
    { label: 'Proof of delivery', done: s.pod !== null },
    { label: 'Delivery accepted', done: s.acceptance === 'accepted' },
    { label: 'Invoice finalised', done: s.receivable !== 'none' },
    { label: 'Receivable financed', done: s.receivable === 'financed' },
  ];
}

export function Journey({ state }: { state: ShipmentState }) {
  const steps = milestones(state);
  const current = steps.findIndex((m) => !m.done);
  const hold = settlementHold(state);

  return (
    <section className={styles.journey} aria-labelledby="journey-heading">
      <div className={styles.route}>
        <h2 id="journey-heading" className={styles.ref}>
          <span className="sr-only">Shipment </span>
          {SHIPMENT.reference.replace('/', ' / ')}
        </h2>
        <div className={styles.legs}>
          <p className={styles.place}>
            <span className={styles.city}>{SHIPMENT.origin.city}</span>
            <span className={styles.coords}>
              {SHIPMENT.origin.country} · {SHIPMENT.origin.coords}
            </span>
          </p>
          <p className={styles.line} aria-label={`${SHIPMENT.distanceKm} km by road`}>
            <span aria-hidden="true">{SHIPMENT.distanceKm} km · FTL road</span>
          </p>
          <p className={styles.place}>
            <span className={styles.city}>{SHIPMENT.destination.city}</span>
            <span className={styles.coords}>
              {SHIPMENT.destination.country} · {SHIPMENT.destination.coords}
            </span>
          </p>
        </div>
      </div>

      <ol className={styles.steps} aria-label="Milestones">
        {steps.map((m, i) => (
          <li
            key={m.label}
            className={styles.step}
            data-state={m.done ? 'done' : i === current ? 'current' : 'todo'}
            aria-current={i === current ? 'step' : undefined}
          >
            <span className={styles.mark}>
              <Icon name={m.done ? 'check' : i === current ? 'dot' : 'ring'} size={14} />
            </span>
            <span className={styles.stepLabel}>
              {m.label}
              <span className="sr-only">{m.done ? ', done' : ', not yet'}</span>
            </span>
          </li>
        ))}
      </ol>
      {hold && (
        <p className={styles.hold}>
          <Icon name="lock" size={16} /> Settlement hold: a dispute is open. Acceptance stays on
          record.
        </p>
      )}
    </section>
  );
}
