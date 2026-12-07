'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { OnlineRoundHistory, PlayersById } from '@/types';

const LapTotalsChart = dynamic(() => import('@/components/match/online/LapTotalsChart'), {
  ssr: false,
});

const LOADING_COPY = 'Loading laps...';
const EMPTY_STATE_COPY = 'Lap charts appear after the first Show.';
const SHOWN_OUTCOME = 'show';
const ROUND_PICKER_CLASS =
  'rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white';
const MESSAGE_CLASS = 'py-8 text-center text-sm text-gray-500 dark:text-gray-400';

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

export default function LapTotalsTab({ rounds, playersById, height }: LapTotalsTabProps) {
  const [selectedDealNumber, setSelectedDealNumber] = useState<number | null>(null);

  if (rounds === undefined) return <p className={MESSAGE_CLASS}>{LOADING_COPY}</p>;

  const shownRounds = rounds.filter(isShownRound);
  if (shownRounds.length === 0) return <p className={MESSAGE_CLASS}>{EMPTY_STATE_COPY}</p>;

  const newestShownRound = shownRounds[shownRounds.length - 1];
  const activeRound =
    shownRounds.find((round) => round.dealNumber === selectedDealNumber) ?? newestShownRound;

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
      />
    </div>
  );
}
