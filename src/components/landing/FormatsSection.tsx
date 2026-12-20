import Link from 'next/link';
import { Wifi } from 'lucide-react';
import { landingFormats, type LandingFormat } from '@/lib/games/landingFormats';

const ONLINE_BADGE_CLASSES =
  'inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';

function FormatCard({ format }: { format: LandingFormat }) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-gray-200 p-5 dark:border-gray-800">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{format.label}</h3>
        {format.online && (
          <span className={ONLINE_BADGE_CLASSES}>
            <Wifi className="h-3 w-3" aria-hidden="true" />
            Online
          </span>
        )}
      </div>
      <p className="mt-2 flex-1 text-sm text-gray-600 dark:text-gray-400">{format.blurb}</p>
      {format.rulesPath && (
        <Link
          href={format.rulesPath}
          className="mt-4 self-start text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          Rules
        </Link>
      )}
    </article>
  );
}

export default function FormatsSection() {
  const formats = landingFormats();

  return (
    <section aria-labelledby="formats-heading" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h2 id="formats-heading" className="text-2xl font-bold text-gray-900 dark:text-white">
        Formats we keep score for
      </h2>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        Pick a format when you create a match. Formats marked Online can be played live with friends.
      </p>
      <ul className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {formats.map((format) => (
          <li key={format.key}>
            <FormatCard format={format} />
          </li>
        ))}
      </ul>
    </section>
  );
}
