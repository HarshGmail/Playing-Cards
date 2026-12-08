'use client';

import PlayerNameLink from '@/components/common/PlayerNameLink';
import type { PlayerMoveQuality } from '@/lib/domain/moveQuality';
import type { PlayersById } from '@/types';

const UNKNOWN_PLAYER_NAME = 'Player';
const EMPTY_VALUE_TEXT = '—';
const LUCK_TITLE = 'Negative means the closed draws beat the expected card';
const EXPLANATION_COPY =
  'Best move = lowest expected hand total from what that player could see; unknown deck cards are averaged.';
const HEADER_CLASS = 'px-2 py-1 text-left text-xs font-medium text-gray-500 dark:text-gray-400';
const NUMERIC_HEADER_CLASS = `${HEADER_CLASS} text-right`;
const CELL_CLASS = 'px-2 py-1.5 text-sm text-gray-700 dark:text-gray-200';
const NUMERIC_CELL_CLASS = `${CELL_CLASS} text-right tabular-nums`;

interface MoveQualityTableProps {
  rows: PlayerMoveQuality[];
  playersById: PlayersById;
  showIdealWins: boolean;
}

function formatPercent(value: number | null): string {
  return value === null ? EMPTY_VALUE_TEXT : `${Math.round(value)}%`;
}

function formatRegret(value: number | null): string {
  return value === null ? EMPTY_VALUE_TEXT : value.toFixed(1);
}

function formatLuck(value: number | null): string {
  if (value === null) return EMPTY_VALUE_TEXT;
  return value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
}

export default function MoveQualityTable({
  rows,
  playersById,
  showIdealWins,
}: MoveQualityTableProps) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem]">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className={HEADER_CLASS}>Player</th>
              <th className={NUMERIC_HEADER_CLASS}>Rounds won</th>
              <th className={NUMERIC_HEADER_CLASS}>Wrong shows</th>
              <th className={NUMERIC_HEADER_CLASS}>Best move</th>
              <th className={NUMERIC_HEADER_CLASS}>Avg regret</th>
              <th className={NUMERIC_HEADER_CLASS}>Missed wins</th>
              <th className={NUMERIC_HEADER_CLASS} title={LUCK_TITLE}>
                Luck
              </th>
              {showIdealWins && <th className={NUMERIC_HEADER_CLASS}>Ideal wins</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const identity = playersById[row.userId];
              return (
                <tr key={row.userId} className="border-b border-gray-100 dark:border-gray-800">
                  <td className={CELL_CLASS}>
                    <PlayerNameLink
                      userId={row.userId}
                      userName={identity?.username ?? ''}
                      displayName={identity?.name ?? UNKNOWN_PLAYER_NAME}
                      profilePicUrl={identity?.profilePicUrl}
                      avatarSize={20}
                      className="text-gray-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                    />
                  </td>
                  <td className={NUMERIC_CELL_CLASS}>{row.roundsWon}</td>
                  <td className={NUMERIC_CELL_CLASS}>{row.wrongShows}</td>
                  <td className={NUMERIC_CELL_CLASS}>{formatPercent(row.bestMovePct)}</td>
                  <td className={NUMERIC_CELL_CLASS}>{formatRegret(row.avgRegret)}</td>
                  <td className={NUMERIC_CELL_CLASS}>{row.missedWinningShows}</td>
                  <td className={NUMERIC_CELL_CLASS}>{formatLuck(row.luck)}</td>
                  {showIdealWins && (
                    <td className={NUMERIC_CELL_CLASS}>{row.idealShowWins}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">{EXPLANATION_COPY}</p>
    </div>
  );
}
