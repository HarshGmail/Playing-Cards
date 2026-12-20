'use client';

import type { PublicFormatRow, PublicStats, PublicStatsTotals } from '@/lib/domain/publicStats';
import { usePublicStatsQuery } from '@/lib/queries/publicStats';

const SECTION_CLASSES = 'mx-auto max-w-6xl px-4 py-12 sm:px-6';
const TILE_CLASSES = 'rounded-xl border border-gray-200 p-5 dark:border-gray-800';
const TILE_VALUE_CLASSES = 'text-3xl font-bold tabular-nums text-gray-900 dark:text-white';
const TILE_LABEL_CLASSES = 'mt-1 text-sm text-gray-600 dark:text-gray-400';
const TABLE_BOX_CLASSES = 'mt-4 overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800';
const TABLE_CLASSES = 'w-full min-w-[28rem] text-sm';
const HEADER_CELL_CLASSES = 'px-4 py-3 text-left font-semibold text-gray-700 dark:text-gray-300';
const NUMERIC_HEADER_CLASSES = `${HEADER_CELL_CLASSES} text-right`;
const BODY_CELL_CLASSES = 'px-4 py-3 text-gray-900 dark:text-white';
const NUMERIC_CELL_CLASSES = `${BODY_CELL_CLASSES} text-right tabular-nums`;
const SKELETON_CLASSES = 'animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800';
const SKELETON_TILE_COUNT = 4;
const LOCALE = 'en-IN';

function formatCount(value: number): string {
  return value.toLocaleString(LOCALE);
}

function totalTiles(totals: PublicStatsTotals): Array<{ label: string; value: number }> {
  return [
    { label: 'Players', value: totals.players },
    { label: 'Matches played', value: totals.matchesPlayed },
    { label: 'Rounds played', value: totals.roundsPlayed },
    { label: 'Live games played', value: totals.liveGamesPlayed },
  ];
}

function TotalTile({ label, value }: { label: string; value: number }) {
  return (
    <li className={TILE_CLASSES}>
      <p className={TILE_VALUE_CLASSES}>{formatCount(value)}</p>
      <p className={TILE_LABEL_CLASSES}>{label}</p>
    </li>
  );
}

function FormatTableRow({ format }: { format: PublicFormatRow }) {
  return (
    <tr className="border-t border-gray-200 dark:border-gray-800">
      <th scope="row" className={`${BODY_CELL_CLASSES} font-medium`}>
        {format.label}
      </th>
      <td className={NUMERIC_CELL_CLASSES}>{formatCount(format.matches)}</td>
      <td className={NUMERIC_CELL_CLASSES}>{formatCount(format.rounds)}</td>
      <td className={NUMERIC_CELL_CLASSES}>{formatCount(format.players)}</td>
    </tr>
  );
}

function CommunityStatsLoading() {
  return (
    <section aria-busy="true" aria-label="Loading community stats" className={SECTION_CLASSES}>
      <div className="h-8 w-64 animate-pulse rounded bg-gray-100 dark:bg-gray-800" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: SKELETON_TILE_COUNT }, (_, index) => (
          <div key={index} className={`${SKELETON_CLASSES} h-24`} />
        ))}
      </div>
      <div className={`${SKELETON_CLASSES} mt-8 h-56`} />
    </section>
  );
}

function CommunityStatsContent({ stats }: { stats: PublicStats }) {
  return (
    <section aria-labelledby="community-stats-heading" className={SECTION_CLASSES}>
      <h2 id="community-stats-heading" className="text-2xl font-bold text-gray-900 dark:text-white">
        The community so far
      </h2>
      <p className="mt-2 text-gray-600 dark:text-gray-400">
        Live counts from every match played on PlayingCards.
      </p>
      <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {totalTiles(stats.totals).map((tile) => (
          <TotalTile key={tile.label} label={tile.label} value={tile.value} />
        ))}
      </ul>
      <h3 className="mt-10 text-lg font-semibold text-gray-900 dark:text-white">Top formats</h3>
      <div className={TABLE_BOX_CLASSES}>
        <table className={TABLE_CLASSES}>
          <caption className="sr-only">Top formats by matches played</caption>
          <thead className="bg-gray-50 dark:bg-gray-900">
            <tr>
              <th scope="col" className={HEADER_CELL_CLASSES}>
                Format
              </th>
              <th scope="col" className={NUMERIC_HEADER_CLASSES}>
                Matches
              </th>
              <th scope="col" className={NUMERIC_HEADER_CLASSES}>
                Rounds
              </th>
              <th scope="col" className={NUMERIC_HEADER_CLASSES}>
                Players
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.formats.map((format) => (
              <FormatTableRow key={format.key} format={format} />
            ))}
          </tbody>
        </table>
      </div>
      {stats.otherFormatsCount > 0 && (
        <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
          Other formats: {formatCount(stats.otherFormatsCount)} more
        </p>
      )}
    </section>
  );
}

export default function CommunityStatsSection() {
  const query = usePublicStatsQuery();

  if (query.isError) return null;
  if (query.isPending || query.data === undefined) return <CommunityStatsLoading />;
  return <CommunityStatsContent stats={query.data} />;
}
