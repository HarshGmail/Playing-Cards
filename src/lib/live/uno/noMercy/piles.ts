import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import { handOf, withoutPlayer } from '../core/table';
import { ELIMINATION_HAND_SIZE } from './rules';
import { isEliminated } from './seats';
import type { NoMercyTable } from './types';

export interface NoMercyDraw {
  table: NoMercyTable;
  code: string | null;
  reshuffled: boolean;
}

export function withHandFor(table: NoMercyTable, playerId: string, hand: string[]): NoMercyTable {
  return { ...table, hands: { ...table.hands, [playerId]: hand } };
}

function reshuffleForDraw(
  table: NoMercyTable,
  randomBelow: RandomBelow
): { table: NoMercyTable; reshuffled: boolean } {
  const recycled = [...table.discardPile.slice(0, -1), ...table.setAside];
  if (recycled.length === 0) return { table, reshuffled: false };
  return {
    table: {
      ...table,
      drawPile: fisherYatesShuffle(recycled, randomBelow),
      discardPile: table.discardPile.slice(-1),
      setAside: [],
    },
    reshuffled: true,
  };
}

export function drawNoMercyCard(table: NoMercyTable, randomBelow: RandomBelow): NoMercyDraw {
  const ready =
    table.drawPile.length > 0
      ? { table, reshuffled: false }
      : reshuffleForDraw(table, randomBelow);
  const [code, ...rest] = ready.table.drawPile;
  if (code === undefined) return { table: ready.table, code: null, reshuffled: ready.reshuffled };
  return {
    table: { ...ready.table, drawPile: rest },
    code,
    reshuffled: ready.reshuffled,
  };
}

export function giveCards(
  table: NoMercyTable,
  playerId: string,
  count: number,
  randomBelow: RandomBelow
): { table: NoMercyTable; reshuffled: boolean } {
  let current = table;
  let reshuffled = false;
  for (let received = 0; received < count; received += 1) {
    if (handOf(current, playerId).length >= ELIMINATION_HAND_SIZE) break;
    const draw = drawNoMercyCard(current, randomBelow);
    current = draw.table;
    reshuffled = reshuffled || draw.reshuffled;
    if (draw.code === null) break;
    current = withHandFor(current, playerId, [...handOf(current, playerId), draw.code]);
  }
  return {
    table: { ...current, unoCalled: withoutPlayer(current.unoCalled, playerId) },
    reshuffled,
  };
}

export function eliminatePlayer(table: NoMercyTable, playerId: string): NoMercyTable {
  const hand = handOf(table, playerId);
  return {
    ...table,
    eliminated: { ...table.eliminated, [playerId]: hand },
    setAside: [...table.setAside, ...hand],
    hands: { ...table.hands, [playerId]: [] },
    unoCalled: withoutPlayer(table.unoCalled, playerId),
    caughtWindow: table.caughtWindow?.offenderId === playerId ? null : table.caughtWindow,
  };
}

export function settleEliminations(table: NoMercyTable): { table: NoMercyTable; eliminatedIds: string[] } {
  const overflowing = table.seats.filter(
    (playerId) =>
      !isEliminated(table, playerId) && handOf(table, playerId).length >= ELIMINATION_HAND_SIZE
  );
  return overflowing.reduce<{ table: NoMercyTable; eliminatedIds: string[] }>(
    (settled, playerId) => ({
      table: eliminatePlayer(settled.table, playerId),
      eliminatedIds: [...settled.eliminatedIds, playerId],
    }),
    { table, eliminatedIds: [] }
  );
}
