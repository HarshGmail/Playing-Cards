import { Crown } from 'lucide-react';
import Avatar from '@/components/common/Avatar';
import { formatRatingWithUncertainty } from '@/lib/domain/ratingExplainer';
import { getRatingTier, TIER_BADGE_CLASSES } from '@/lib/domain/ratingTier';
import type { PublicLeaderboardRow } from '@/lib/domain/publicLeaderboard';

const SCROLL_BOX_CLASSES =
  'h-[360px] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 lg:h-[420px]';
const ROW_CLASSES = 'flex items-center gap-3 px-4 py-3';
const RANK_CLASSES = 'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold';
const DEFAULT_RANK_CLASSES = 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300';
const TOP_RANK_CLASSES: Record<number, string> = {
  1: 'bg-gradient-to-br from-yellow-300 to-amber-500 text-amber-950',
  2: 'bg-gradient-to-br from-gray-200 to-gray-400 text-gray-800',
  3: 'bg-gradient-to-br from-orange-300 to-orange-600 text-orange-950',
};

function rankClassesFor(rank: number): string {
  return TOP_RANK_CLASSES[rank] ?? DEFAULT_RANK_CLASSES;
}

function LeaderboardLine({ row }: { row: PublicLeaderboardRow }) {
  const tier = getRatingTier(row.rating);
  return (
    <li className={ROW_CLASSES}>
      <span className={`${RANK_CLASSES} ${rankClassesFor(row.rank)}`}>
        {row.rank === 1 ? <Crown className="h-4 w-4" aria-label="Rank 1" /> : row.rank}
      </span>
      <Avatar name={row.name} profilePicUrl={row.profilePicUrl} size={36} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-gray-900 dark:text-white">{row.name}</p>
        <p className="truncate text-xs text-gray-500 dark:text-gray-400">@{row.username}</p>
      </div>
      <div className="flex-shrink-0 text-right">
        <p className="font-bold tabular-nums text-gray-900 dark:text-white">
          {formatRatingWithUncertainty(row.rating, row.ratingUncertainty)}
        </p>
        <span
          className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${TIER_BADGE_CLASSES[tier]}`}
        >
          {tier}
        </span>
        <p className="mt-0.5 text-xs tabular-nums text-gray-500 dark:text-gray-400">{row.gamesPlayed} games</p>
      </div>
    </li>
  );
}

export default function PublicLeaderboardPanel({ rows }: { rows: PublicLeaderboardRow[] }) {
  return (
    <section aria-labelledby="global-leaderboard-heading" className="space-y-4">
      <h2
        id="global-leaderboard-heading"
        className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-white"
      >
        <Crown className="h-6 w-6 text-yellow-600 dark:text-yellow-500" aria-hidden="true" />
        Global rankings
      </h2>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-gray-600 dark:border-gray-700 dark:text-gray-400">
          No ranked players yet. Be the first to play.
        </p>
      ) : (
        <ol
          aria-label="Global rankings"
          tabIndex={0}
          className={`${SCROLL_BOX_CLASSES} divide-y divide-gray-200 dark:divide-gray-800`}
        >
          {rows.map((row) => (
            <LeaderboardLine key={row.username} row={row} />
          ))}
        </ol>
      )}
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Top players by rating. Sign up to join them.
      </p>
    </section>
  );
}
