import type { LiveRoundScores } from '../../engine';
import { handPoints } from '../core/cards';
import { handOf } from '../core/table';
import { isEliminated } from './seats';
import type { NoMercyTable } from './types';

const WINNER_POINTS = 0;

function pointsFor(table: NoMercyTable, playerId: string): number {
  if (playerId === table.winnerId) return WINNER_POINTS;
  const hand = isEliminated(table, playerId) ? (table.eliminated[playerId] ?? []) : handOf(table, playerId);
  return handPoints(hand);
}

export function noMercyRoundScores(table: NoMercyTable): LiveRoundScores | null {
  if (table.winnerId === null) return null;
  return {
    enteredBy: table.winnerId,
    entries: table.seats.map((playerId) => ({ playerId, value: pointsFor(table, playerId) })),
  };
}
