import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Privacy Policy — Jeeptify',
  description: 'Privacy Policy for Jeeptify (Iligan City Jeepney Transit Map).',
};

export default function PrivacyPolicyPage() {
  return (
    <main className="h-screen w-screen overflow-y-auto bg-canvas text-transit-text px-4 py-10">
      <article className="max-w-2xl mx-auto bg-white rounded-[18px] border border-black/[0.08] shadow-float p-6 sm:p-8 space-y-6 text-sm leading-relaxed select-text">
        <div className="flex items-center justify-between gap-4 border-b border-black/[0.06] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-transit-text">
              Privacy Policy
            </h1>
            <p className="text-xs text-transit-secondary mt-0.5">
              Jeeptify — Iligan City Jeepney Transit Map
            </p>
          </div>
          <Link
            href="/"
            className="text-xs font-semibold text-accent hover:underline shrink-0"
          >
            ← Back to map
          </Link>
        </div>

        <section className="space-y-2">
          <h2 className="font-semibold text-base text-transit-text">
            1. Overview
          </h2>
          <p className="text-transit-secondary">
            Jeeptify is designed as a privacy-first, client-side transit guide
            for Iligan City. We do not require accounts, do not run analytics
            trackers, and do not sell or share personal information.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base text-transit-text">
            2. Location (GPS) Data
          </h2>
          <p className="text-transit-secondary">
            If you grant location permission (for <em>Locate me</em>,{' '}
            <em>Near me</em>, <em>Use my location</em>, or{' '}
            <em>Live Ride Mode</em>), your coordinates are processed strictly on
            your device inside your browser to measure distance to jeepney
            routes. Jeeptify never sends, logs, or stores your GPS location on
            any server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base text-transit-text">
            3. Local Device Storage
          </h2>
          <p className="text-transit-secondary">
            Your preferences—such as starred routes, saved places (Home, School,
            Work), recent trips, and language choice (English or Bisaya)—are
            saved only in your browser&apos;s <code className="font-mono text-xs">localStorage</code>.
            You can clear this data at any time from the app or your browser
            settings.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base text-transit-text">
            4. Third-Party Services
          </h2>
          <p className="text-transit-secondary">
            To display the map and search place names, your browser makes direct
            requests to:
          </p>
          <ul className="list-disc pl-5 text-transit-secondary space-y-1">
            <li>
              <strong>OpenFreeMap</strong> (OpenStreetMap vector map tiles and
              map styles).
            </li>
            <li>
              <strong>Photon by Komoot</strong> (place name autocomplete bounded
              to Iligan City when you type in the trip search box).
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold text-base text-transit-text">
            5. Contact
          </h2>
          <p className="text-transit-secondary">
            For privacy questions or route data corrections, contact{' '}
            <a
              href="mailto:corrections@jeeptify.local"
              className="text-accent font-medium hover:underline"
            >
              corrections@jeeptify.local
            </a>
            .
          </p>
        </section>
      </article>
    </main>
  );
}
