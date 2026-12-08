'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import MoveQualityTable, {
  type MoveQualityTableRow,
} from '@/components/match/online/MoveQualityTable';
import type { IdealShowMarker } from '@/components/match/online/LapTotalsChart';
import {
  matchMoveQuality,
  moveQualityForRound,
  type IdealShowOpportunity,
  type PlayerMoveQuality,
  type SeatMoveQuality,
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
const IDEAL_WIN_COUNT_FOR_ROUND = 1;
const NO_IDEAL_WIN_COUNT = 0;
const ROUND_PICKER_CLASS =
  'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white';
const MESSAGE_CLASS = 'py-8 text-center text-sm text-gray-500 dark:text-gray-400';
const SCOPE_BUTTON_BASE_CLASS = 'rounded-md px-2.5 py-1 text-xs font-medium transition-colors';
const SCOPE_BUTTON_ACTIVE_CLASS = 'bg-gray-900 text-white dark:bg-white dark:text-gray-900';
const SCOPE_BUTTON_IDLE_CLASS =
  'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800';

const SCOPES = [
  { value: 'round', label: 'This round' },
  { value: 'match', label: 'Whole match' },
] as const;

type QualityScope = (typeof SCOPES)[number]['value'];

interface ShownRound extends OnlineRoundHistory {
  show: { userId: string };
}

interface LapTotalsTabProps {
  rounds: OnlineRoundHistory[] | undefined;
  playersById: PlayersById;
  height?: number;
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

function roundRowOf(seat: SeatMoveQuality, idealUserId: string | undefined): MoveQualityTableRow {
  return {
    userId: seat.userId,
    bestMovePct: seat.bestMovePct,
    avgRegret: seat.avgRegret,
    missedWinningShows: seat.missedWinningShows,
    luck: seat.luck,
    idealShowWins: idealUserId === seat.userId ? IDEAL_WIN_COUNT_FOR_ROUND : NO_IDEAL_WIN_COUNT,
  };
}

function matchRowOf(player: PlayerMoveQuality): MoveQualityTableRow {
  return {
    userId: player.userId,
    bestMovePct: player.bestMovePct,
    avgRegret: player.avgRegret,
    missedWinningShows: player.missedWinningShows,
    luck: player.luck,
    idealShowWins: player.idealShowWins,
  };
}

export default function LapTotalsTab({ rounds, playersById, height }: LapTotalsTabProps) {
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
  const matchQuality = useMemo(
    () => (qualityScope === 'match' ? matchMoveQuality(shownRounds) : []),
    [qualityScope, shownRounds]
  );

  if (rounds === undefined) return <p className={MESSAGE_CLASS}>{LOADING_COPY}</p>;
  if (activeRound === undefined) return <p className={MESSAGE_CLASS}>{EMPTY_STATE_COPY}</p>;

  const idealWinner = roundQuality?.ideal.winner ?? null;
  const tableRows =
    qualityScope === 'match'
      ? matchQuality.map(matchRowOf)
      : (roundQuality?.seats ?? []).map((seat) => roundRowOf(seat, idealWinner?.userId));
  const showsRoundUnavailable = qualityScope === 'round' && roundQuality === null;

  return (
    <div className="space-y-3">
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
      <LapTotalsChart
        key={activeRound.dealNumber}
        players={activeRound.players}
        showerId={activeRound.show.userId}
        playersById={playersById}
        height={height}
        idealShow={idealMarkerOf(idealWinner, playersById)}
      />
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
                qualityScope === scope.value ? SCOPE_BUTTON_ACTIVE_CLASS : SCOPE_BUTTON_IDLE_CLASS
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
        <MoveQualityTable rows={tableRows} playersById={playersById} />
      )}
    </div>
  );
}
