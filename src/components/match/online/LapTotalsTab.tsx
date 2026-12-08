'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import FittedChart from '@/components/match/charts/FittedChart';
import MoveQualityTable from '@/components/match/online/MoveQualityTable';
import type { IdealShowMarker } from '@/components/match/online/LapTotalsChart';
import {
  matchMoveQuality,
  moveQualityForRound,
  type IdealShowOpportunity,
} from '@/lib/domain/moveQuality';
import type { OnlineRoundHistory, PlayersById } from '@/types';

const LapTotalsChart = dynamic(() => import('@/components/match/online/LapTotalsChart'), {
  ssr: false,
});

const LOADING_COPY = 'Loading laps...';
const EMPTY_STATE_COPY = 'Lap charts appear after the first Show.';
const NO_MOVE_HISTORY_COPY =
  "Move quality isn't available for this round because its move history wasn't recorded.";
const SHOWN_OUTCOME = 'show';
const UNKNOWN_PLAYER_NAME = 'Player';
const ROUND_PICKER_CLASS =
  'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white';
const MESSAGE_CLASS = 'py-8 text-center text-sm text-gray-500 dark:text-gray-400';
const SCOPE_BUTTON_BASE_CLASS = 'rounded-md px-2.5 py-1 text-xs font-medium transition-colors';
const SCOPE_BUTTON_ACTIVE_CLASS = 'bg-gray-900 text-white dark:bg-white dark:text-gray-900';
const SCOPE_BUTTON_IDLE_CLASS =
  'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800';
const STACK_CLASS = 'space-y-3';
const FILL_STACK_CLASS = 'flex min-h-0 flex-1 flex-col gap-3';
const FILL_SPLIT_CLASS =
  'grid min-h-0 flex-1 grid-cols-[minmax(0,65fr)_minmax(0,35fr)] grid-rows-[minmax(0,1fr)] gap-4';

const SCOPES = [
  { value: 'round', label: 'This round' },
  { value: 'match', label: 'Whole match' },
] as const;

type QualityScope = (typeof SCOPES)[number]['value'];

interface ShownRound extends OnlineRoundHistory {
  show: { userId: string; correct: boolean };
}

interface LapTotalsTabProps {
  rounds: OnlineRoundHistory[] | undefined;
  playersById: PlayersById;
  height?: number;
  fillHeight?: boolean;
}

function isShownRound(round: OnlineRoundHistory): round is ShownRound {
  return round.outcome === SHOWN_OUTCOME && round.show !== null;
}

function nameOf(userId: string, playersById: PlayersById): string {
  return playersById[userId]?.name ?? UNKNOWN_PLAYER_NAME;
}

function idealMarkerOf(
  opportunity: IdealShowOpportunity | null,
  playersById: PlayersById
): IdealShowMarker | null {
  if (opportunity === null) return null;
  const name = nameOf(opportunity.userId, playersById);
  return {
    lap: opportunity.lap,
    label: `Ideal: ${name} could show & win (lap ${opportunity.lap}, total ${opportunity.total})`,
  };
}

export default function LapTotalsTab({
  rounds,
  playersById,
  height,
  fillHeight = false,
}: LapTotalsTabProps) {
  const [selectedDealNumber, setSelectedDealNumber] = useState<number | null>(null);
  const [qualityScope, setQualityScope] = useState<QualityScope>('round');

  const shownRounds = useMemo(() => (rounds ?? []).filter(isShownRound), [rounds]);
  const newestShownRound = shownRounds[shownRounds.length - 1];
  const activeRound =
    shownRounds.find((round) => round.dealNumber === selectedDealNumber) ?? newestShownRound;

  const roundQuality = useMemo(
    () => (activeRound ? moveQualityForRound(activeRound) : null),
    [activeRound]
  );
  const roundRows = useMemo(
    () => (activeRound ? matchMoveQuality([activeRound]) : []),
    [activeRound]
  );
  const matchRows = useMemo(() => matchMoveQuality(shownRounds), [shownRounds]);

  if (rounds === undefined) return <p className={MESSAGE_CLASS}>{LOADING_COPY}</p>;
  if (activeRound === undefined) return <p className={MESSAGE_CLASS}>{EMPTY_STATE_COPY}</p>;

  const idealWinner = roundQuality?.ideal.winner ?? null;
  const isWholeMatch = qualityScope === 'match';
  const showsRoundUnavailable = !isWholeMatch && roundQuality === null;

  return (
    <div className={fillHeight ? FILL_STACK_CLASS : STACK_CLASS}>
      <div className="flex justify-end">
        <select
          aria-label="Round"
          value={activeRound.dealNumber}
          onChange={(event) => setSelectedDealNumber(Number(event.target.value))}
          className={ROUND_PICKER_CLASS}
        >
          {shownRounds.map((round) => (
            <option key={round.dealNumber} value={round.dealNumber}>
              Round {round.round}
            </option>
          ))}
        </select>
      </div>
      <div className={fillHeight ? FILL_SPLIT_CLASS : STACK_CLASS}>
        <FittedChart fillHeight={fillHeight} fallbackHeight={height}>
          {(chartHeight) => (
            <LapTotalsChart
              key={activeRound.dealNumber}
              players={activeRound.players}
              showerId={activeRound.show.userId}
              playersById={playersById}
              height={chartHeight}
              idealShow={idealMarkerOf(idealWinner, playersById)}
            />
          )}
        </FittedChart>
        <div className={fillHeight ? FILL_STACK_CLASS : STACK_CLASS}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white">Move quality</h3>
            <div role="group" aria-label="Move quality scope" className="flex gap-1">
              {SCOPES.map((scope) => (
                <button
                  key={scope.value}
                  type="button"
                  aria-pressed={qualityScope === scope.value}
                  onClick={() => setQualityScope(scope.value)}
                  className={`${SCOPE_BUTTON_BASE_CLASS} ${
                    qualityScope === scope.value
                      ? SCOPE_BUTTON_ACTIVE_CLASS
                      : SCOPE_BUTTON_IDLE_CLASS
                  }`}
                >
                  {scope.label}
                </button>
              ))}
            </div>
          </div>
          {showsRoundUnavailable ? (
            <p className={MESSAGE_CLASS}>{NO_MOVE_HISTORY_COPY}</p>
          ) : (
            <MoveQualityTable
              rows={isWholeMatch ? matchRows : roundRows}
              playersById={playersById}
              showIdealWins={isWholeMatch}
            />
          )}
        </div>
      </div>
    </div>
  );
}
