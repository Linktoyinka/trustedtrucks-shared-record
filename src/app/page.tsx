import { Workspace } from '@/components/Workspace';
import { buildChain } from '@/domain/chain';
import { SEED_EVENTS } from '@/domain/seed';

export default async function Page() {
  // Hashed once at build time, so the first paint already carries real fingerprints.
  const seedChain = await buildChain(SEED_EVENTS);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="wordmark" href="https://www.trustedtrucks.com" rel="noopener">
            TRUSTEDTRUCKS<sup>®</sup>
          </a>
          <p className="topbar-label">Illustrative / not live data</p>
        </div>
      </header>
      <main id="main" className="wrap page">
        <Workspace seedChain={seedChain} />
      </main>
      <footer className="wrap footer">
        <p>
          Concept by Abdullahi Afolabi. Sample data. Not affiliated with TrustedTrucks or Konfidio.
        </p>
      </footer>
    </>
  );
}
