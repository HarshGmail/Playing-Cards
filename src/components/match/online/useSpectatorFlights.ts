'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  putDownFlightPlans,
  tableEventKeyOf,
  type CardFlightPlan,
} from '@/lib/domain/spectatorCommentary';
import type { OnlineTableView, PublicTableEvent } from '@/lib/domain/onlineShowdown';
import { centerWithin } from './elementGeometry';

export interface ActiveCardFlight extends CardFlightPlan {
  id: string;
}

interface UseSpectatorFlightsInput {
  table: Pick<OnlineTableView, 'dealNumber' | 'lastEvent'>;
  containerRef: RefObject<HTMLElement>;
  deckRef: RefObject<HTMLElement>;
  pileRef: RefObject<HTMLElement>;
  seatElementFor: (playerId: string) => HTMLElement | null;
}

export function useSpectatorFlights({
  table,
  containerRef,
  deckRef,
  pileRef,
  seatElementFor,
}: UseSpectatorFlightsInput) {
  const reduceMotion = useReducedMotion();
  const [flights, setFlights] = useState<ActiveCardFlight[]>([]);
  const eventKey = tableEventKeyOf(table);
  const seenKey = useRef<string | null>(eventKey);
  const lastEvent: PublicTableEvent | null = table.lastEvent;

  useEffect(() => {
    if (eventKey === seenKey.current) return;
    seenKey.current = eventKey;
    if (reduceMotion || !lastEvent || eventKey === null) return;
    const container = containerRef.current;
    const deck = deckRef.current;
    const pile = pileRef.current;
    const seat = seatElementFor(lastEvent.playerId);
    if (!container || !deck || !pile || !seat) return;
    const plans = putDownFlightPlans(lastEvent, {
      seat: centerWithin(seat, container),
      pile: centerWithin(pile, container),
      deck: centerWithin(deck, container),
    });
    if (plans.length === 0) return;
    setFlights((current) => [
      ...current,
      ...plans.map((plan, index) => ({ ...plan, id: `${eventKey}-${index}` })),
    ]);
  }, [eventKey, lastEvent, reduceMotion, containerRef, deckRef, pileRef, seatElementFor]);

  const finishFlight = useCallback((id: string) => {
    setFlights((current) => current.filter((flight) => flight.id !== id));
  }, []);

  return { flights, finishFlight };
}
