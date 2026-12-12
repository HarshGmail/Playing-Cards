'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { RankChanges } from '@/lib/domain/rankChanges';
import { getPositionColor } from '@/lib/domain/positionColor';
import { POSITION_CLASSES } from '@/components/match/positionClasses';
import PlayerNameLink from '@/components/common/PlayerNameLink';
import StreakBadge from '@/components/streaks/StreakBadge';
import {
  MovedRowFlash,
  RANK_SPRING,
  RankDeltaChip,
  type GameStreaksByPlayer,
} from '@/components/match/rankEffects';
import { formatWinChance } from '@/components/match/WinChancePanel';
import LuckMeter from '@/components/match/online/LuckMeter';
import type { StandingMoveQualityView } from '@/lib/domain/moveQualityStandings';
import type { PlayersById } from '@/types';

interface StandingsEntry {
  position: number;
  playerId: string;
  name: string;
  total: number;
  gapToLeader: number;
  gapToAhead: number | null;
  isDnf: boolean;
  isSharedPosition: boolean;
  isLast: boolean;
  gamesWon: number;
}

interface StandingsTableProps {
  entries: StandingsEntry[];
  playersById: PlayersById;
  changes: RankChanges;
  gameStreaks?: GameStreaksByPlayer;
  winChanceById?: Map<string, number>;
  moveQualityById?: Map<string, StandingMoveQualityView>;
  large?: boolean;
  dense?: boolean;
}

const ROW_GRID =
  'grid grid-cols-[1.75rem_minmax(0,1fr)_2.5rem_3.25rem_3rem] sm:grid-cols-[1.75rem_minmax(0,1fr)_2.5rem_3.25rem_3rem_3rem] lg:grid-cols-[1.75rem_minmax(0,1fr)_2.5rem_3.25rem_3rem] items-center gap-x-2 sm:gap-x-3';

const NO_GAP = '—';

function formatGap(entry: StandingsEntry): string {
  return entry.position === 1 || entry.gapToLeader === 0 ? NO_GAP : `+${entry.gapToLeader}`;
}

function formatInterval(entry: StandingsEntry): string {
  return entry.gapToAhead === null || entry.gapToAhead === 0 ? NO_GAP : `+${entry.gapToAhead}`;
}

type GapMetric = 'interval' | 'gap';

const ALTERNATE_EVERY_MS = 2500;

const GAP_METRICS: Record<
  GapMetric,
  { label: string; title: string; format: (entry: StandingsEntry) => string }
> = {
  interval: {
    label: 'Int.',
    title: 'Interval: gap to the player just above',
    format: formatInterval,
  },
  gap: { label: 'Gap', title: 'Gap to the leader', format: formatGap },
};

function useAlternatingGapMetric(): GapMetric {
  const [metric, setMetric] = useState<GapMetric>('interval');
  useEffect(() => {
    const timer = window.setInterval(
      () => setMetric((current) => (current === 'interval' ? 'gap' : 'interval')),
      ALTERNATE_EVERY_MS
    );
    return () => window.clearInterval(timer);
  }, []);
  return metric;
}

function AlternatingValue({ metric, children }: { metric: GapMetric; children: string }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={metric}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18 }}
        className="block"
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

export default function StandingsTable({
  entries,
  playersById,
  changes,
  gameStreaks,
  winChanceById,
  moveQualityById,
  large = false,
  dense = false,
}: StandingsTableProps) {
  const alternatingMetric = useAlternatingGapMetric();
  const alternating = GAP_METRICS[alternatingMetric];
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6 text-center dark:border-gray-700 dark:bg-gray-800">
        <p className="text-gray-600 dark:text-gray-400">No leaderboard data yet</p>
      </div>
    );
  }

  const nameSize = large ? 'text-base xl:text-lg' : dense ? 'text-sm' : 'text-sm sm:text-base';
  const totalSize = large ? 'text-xl xl:text-2xl' : dense ? 'text-base' : 'text-base sm:text-lg';
  const rowPadding = large ? 'py-3' : dense ? 'py-1.5' : 'py-2.5';

  return (
    <section
      aria-label="Standings"
      className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
    >
      <div
        className={`${ROW_GRID} border-b border-gray-200 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:text-gray-400`}
      >
        <span className="text-center">#</span>
        <span>Player</span>
        <span className="text-center" title="Rounds won">
          Won
        </span>
        <span className="text-right">Total</span>
        <span className="hidden text-right sm:block lg:hidden" title="Gap to the leader">
          Gap
        </span>
        <span className="hidden text-right sm:block lg:hidden" title={GAP_METRICS.interval.title}>
          {GAP_METRICS.interval.label}
        </span>
        <span className="text-right sm:hidden lg:block" title={alternating.title}>
          <AlternatingValue metric={alternatingMetric}>{alternating.label}</AlternatingValue>
        </span>
      </div>

      <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
        {entries.map((entry) => {
          const colors =
            POSITION_CLASSES[getPositionColor(entry.position, entry.isLast, entry.isDnf)];
          const change = changes.get(entry.playerId);
          const winChance = winChanceById?.get(entry.playerId);
          const moveQuality = moveQualityById?.get(entry.playerId);
          const identity = playersById[entry.playerId];

          return (
            <motion.div
              key={entry.playerId}
              layout="position"
              transition={RANK_SPRING}
              className={`relative ${ROW_GRID} px-3 ${rowPadding}`}
            >
              <MovedRowFlash change={change} />
              <div
                className={`relative flex h-6 w-6 items-center justify-center justify-self-center rounded-full text-xs font-bold ${colors.badge}`}
              >
                {entry.position}
              </div>
              <div className="relative min-w-0">
                <p className={`font-medium text-gray-900 dark:text-white ${nameSize}`}>
                  <PlayerNameLink
                    userId={entry.playerId}
                    userName={identity?.username ?? ''}
                    displayName={entry.name}
                    profilePicUrl={identity?.profilePicUrl}
                    className="text-gray-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                  />
                  {entry.isSharedPosition && (
                    <span className="ml-1 text-xs text-gray-500 dark:text-gray-400">(tied)</span>
                  )}
                  <StreakBadge
                    kind="game"
                    count={gameStreaks?.get(entry.playerId) ?? 0}
                    className="ml-1.5 align-middle"
                  />
                  <RankDeltaChip change={change} className="ml-1.5 align-middle" />
                </p>
                {entry.isDnf && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">Did Not Finish</p>
                )}
                {winChance !== undefined && !entry.isDnf && (
                  <p className="text-xs tabular-nums text-blue-700 dark:text-blue-300">
                    {formatWinChance(winChance)} to win
                  </p>
                )}
                {moveQuality !== undefined && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs tabular-nums text-gray-600 dark:text-gray-300">
                    <span title="Best move: share of put-downs that were a best move">
                      Best move {moveQuality.bestMoveText}
                    </span>
                    <span className="inline-flex items-center gap-1.5" title={moveQuality.luckTitle}>
                      Luck
                      {moveQuality.luckMeterPosition !== null && (
                        <LuckMeter
                          position={moveQuality.luckMeterPosition}
                          label={`Luck ${moveQuality.luckText}`}
                          title={moveQuality.luckTitle}
                        />
                      )}
                      <span className="font-semibold text-gray-700 dark:text-gray-200">
                        {moveQuality.luckText}
                      </span>
                    </span>
                  </div>
                )}
              </div>
              <p className="relative text-center font-semibold tabular-nums text-gray-700 dark:text-gray-200">
                {entry.gamesWon}
              </p>
              <p
                className={`relative text-right font-bold tabular-nums text-gray-900 dark:text-white ${totalSize}`}
              >
                {entry.total}
              </p>
              <p className="relative hidden text-right text-xs tabular-nums text-gray-500 dark:text-gray-400 sm:block lg:hidden">
                {formatGap(entry)}
              </p>
              <p className="relative hidden text-right text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300 sm:block lg:hidden">
                {formatInterval(entry)}
              </p>
              <p className="relative text-right text-xs font-semibold tabular-nums text-gray-700 dark:text-gray-300 sm:hidden lg:block">
                <AlternatingValue metric={alternatingMetric}>
                  {alternating.format(entry)}
                </AlternatingValue>
              </p>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
