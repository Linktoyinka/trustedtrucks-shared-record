import { ROLE_IDS, ROLES } from '@/domain/roles';
import { SHIPMENT } from '@/domain/shipment';
import styles from './Intro.module.css';

/** The first thing a visitor reads: what this is and the two things to do with it. */
export function Intro() {
  return (
    <section className={styles.intro} aria-labelledby="intro-heading">
      <div className={styles.copy}>
        <h1 id="intro-heading" className={styles.headline}>
          One shipment, five companies.
        </h1>
        <p className={styles.lede}>
          Each sees only what it needs. Move the shipment forward, or look at it through anyone’s
          eyes.
        </p>
      </div>

      <div className={styles.route}>
        <p className={styles.ref}>
          <span className="sr-only">Shipment </span>
          {SHIPMENT.reference.replace('/', ' / ')}
        </p>
        <p className={styles.legs}>
          <span className={styles.city}>{SHIPMENT.origin.city}</span>
          <span className={styles.line}>{SHIPMENT.distanceKm} km by road</span>
          <span className={styles.city}>{SHIPMENT.destination.city}</span>
        </p>
        <p className={styles.parties}>{ROLE_IDS.map((r) => ROLES[r].company).join(', ')}.</p>
      </div>
    </section>
  );
}
