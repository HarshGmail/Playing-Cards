'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { showdownRankLabel } from '@/lib/cards/showdownCards';
import {
  latestPutDownRating,
  MOVE_RATING_VISIBLE_MS,
  tableEventKeyOf,
  type SpectatorCommentaryTable,
} from '@/lib/domain/spectatorCommentary';
import { useOnlineRoundHistoryQuery } from '@/lib/queries/onlineShowdown';
import type { PlayersById } from '@/types';
import PlayingCard, { CardBack } from './PlayingCard';
import SpectatorFlight from './SpectatorFlight';
import SpectatorSeat, { type SeatRating } from './SpectatorSeat';
import { useSpectatorFlights } from './useSpectatorFlights';

const PILE_LABEL_CLASSES = 'text-[10px] font-semibold uppercase tracking-wider text-emerald-50/80';
const UNKNOWN_PLAYER_NAME = 'Player';

interface SpectatorTableProps {
  matchId: string;
  table: SpectatorCommentaryTable;
  playersById: PlayersById;
  statusLine: ReactNode;
  deckRef: RefObject<HTMLDivElement>;
  seatRefFor: (playerId: string) => (element: HTMLDivElement | null) => void;
  seatElementFor: (playerId: string) => HTMLElement | null;
}

export default function SpectatorTable({
  matchId,
  table,
  playersById,
  statusLine,
  deckRef,
  seatRefFor,
  seatElementFor,
}: SpectatorTableProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const roundHistory = useOnlineRoundHistoryQuery(matchId, true);
  const eventKey = tableEventKeyOf(table);
  const [baselineKey] = useState(eventKey);
  const rating = latestPutDownRating(roundHistory.data ?? [], table.dealNumber, table.lastEvent);
  const ratingKey = rating && eventKey !== baselineKey ? eventKey : null;
  const [fadedKey, setFadedKey] = useState<string | null>(null);

  useEffect(() => {
    if (ratingKey === null) return;
    const timer = window.setTimeout(() => setFadedKey(ratingKey), MOVE_RATING_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [ratingKey]);

  const { flights, finishFlight } = useSpectatorFlights({
    table,
    containerRef: rootRef,
    deckRef,
    pileRef,
    seatElementFor,
  });

  const ratedPlayerId = table.lastEvent?.playerId ?? null;
  const seatRating: SeatRating | null =
    rating && ratingKey ? { label: rating, faded: fadedKey === ratingKey } : null;
  const nameOf = (playerId: string) => playersById[playerId]?.name ?? UNKNOWN_PLAYER_NAME;

  return (
    <div className="space-y-3">
      {statusLine}
      <div
        ref={rootRef}
        className="relative flex flex-col gap-4 overflow-hidden rounded-[2rem] bg-gradient-to-b from-emerald-600 to-emerald-800 p-3 shadow-inner dark:from-emerald-800 dark:to-emerald-950 sm:p-5 lg:min-h-[40rem] lg:gap-8 lg:p-8"
      >
        <div className="flex flex-wrap justify-center gap-3 lg:gap-5">
          {table.seats.map((seat) => (
            <SpectatorSeat
              key={seat.playerId}
              name={nameOf(seat.playerId)}
              profilePicUrl={playersById[seat.playerId]?.profilePicUrl ?? null}
              hand={table.allHands[seat.playerId] ?? []}
              jokerRank={table.jokerRank}
              isTurn={table.turnPlayerId === seat.playerId}
              rating={seat.playerId === ratedPlayerId ? seatRating : null}
              seatRef={seatRefFor(seat.playerId)}
            />
          ))}
        </div>

        <div className="flex flex-1 items-center justify-center gap-5 lg:gap-14">
          <div className="flex flex-col items-center gap-1">
            <div ref={deckRef} className="relative">
              <CardBack size="md" />
            </div>
            <span className={PILE_LABEL_CLASSES}>{`Deck · ${table.closedCount}`}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div ref={pileRef} className="flex h-[4.5rem] w-[3.25rem] items-center justify-center">
              {table.openCard && (
                <PlayingCard code={table.openCard} size="md" jokerRank={table.jokerRank} />
              )}
            </div>
            <span className={PILE_LABEL_CLASSES}>{`Open · ${table.openPileCount}`}</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <div className="rotate-6">
              <PlayingCard code={table.jokerCard} size="sm" jokerRank={table.jokerRank} />
            </div>
            <span
              className={PILE_LABEL_CLASSES}
            >{`Joker · ${showdownRankLabel(table.jokerRank)}`}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className={PILE_LABEL_CLASSES}>Next up, in draw order</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {table.upcomingCards.map((code, index) => (
              <PlayingCard
                key={`${code}-${index}`}
                code={code}
                size="sm"
                jokerRank={table.jokerRank}
                className="shrink-0"
              />
            ))}
          </div>
        </div>

        {flights.map((flight) => (
          <SpectatorFlight
            key={flight.id}
            plan={flight}
            jokerRank={table.jokerRank}
            onDone={() => finishFlight(flight.id)}
          />
        ))}
      </div>
    </div>
  );
}
