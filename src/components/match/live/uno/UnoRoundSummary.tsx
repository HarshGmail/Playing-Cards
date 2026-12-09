'use client';

import { Trophy } from 'lucide-react';
import Avatar from '@/components/common/Avatar';
import { handPoints } from '@/lib/live/uno/core/cards';
import type { UnoTableView } from '@/lib/live/uno/core/types';
import type { PlayersById } from '@/types';
import UnoCardFace, { type UnoFace } from './UnoCardFace';

const AVATAR_SIZE = 32;

interface UnoRoundSummaryProps {
  table: UnoTableView;
  playersById: PlayersById;
  demoRound: boolean;
  faceOf?: (code: string) => UnoFace;
  scoreOf?: (playerId: string, hand: string[]) => number;
}

const plainFace = (code: string): UnoFace => ({ code });

const classicScoreOf = (playerId: string, hand: string[], winnerId: string | null) =>
  playerId === winnerId ? 0 : handPoints(hand);

export default function UnoRoundSummary({
  table,
  playersById,
  demoRound,
  faceOf = plainFace,
  scoreOf,
}: UnoRoundSummaryProps) {
  const revealed = table.revealedHands ?? {};
  const winnerName = table.winnerId ? (playersById[table.winnerId]?.name ?? 'Player') : null;
  return (
    <section
      aria-label="Round result"
      className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/20"
    >
      <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
        <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden />
        {winnerName} is out first
        {demoRound && <span className="font-normal text-gray-600 dark:text-gray-400"> · demo, not recorded</span>}
      </p>
      <ul className="mt-3 space-y-3">
        {table.seats.map((seat) => {
          const hand = revealed[seat.playerId] ?? [];
          const identity = playersById[seat.playerId];
          return (
            <li key={seat.playerId} className="flex items-center gap-3">
              <Avatar name={identity?.name ?? 'Player'} profilePicUrl={identity?.profilePicUrl ?? null} size={AVATAR_SIZE} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center justify-between gap-2 text-xs font-semibold text-gray-800 dark:text-gray-200">
                  <span className="truncate">{identity?.name ?? 'Player'}</span>
                  <span className="tabular-nums">
                    {scoreOf ? scoreOf(seat.playerId, hand) : classicScoreOf(seat.playerId, hand, table.winnerId)} pts
                  </span>
                </p>
                <div className="mt-1 flex flex-wrap gap-0.5">
                  {hand.map((code, index) => (
                    <UnoCardFace key={`${code}-${index}`} {...faceOf(code)} size="xs" />
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
