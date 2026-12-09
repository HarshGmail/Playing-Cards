import { IllegalLiveActionError } from '../../engine';
import { parseUnoCard, UNO_PALETTES, type UnoCard, type UnoColour } from './cards';
import { activeFaceOf, type UnoSide } from './faces';
import type { UnoDirection, UnoTable } from './types';

export function illegal(code: string, message: string): IllegalLiveActionError {
  return new IllegalLiveActionError(code, message);
}

export function sideOf(table: UnoTable): UnoSide {
  return table.side ?? 'light';
}

export function paletteOf(table: UnoTable): readonly UnoColour[] {
  return UNO_PALETTES[sideOf(table)];
}

export function activeCodeOf(table: UnoTable, storedCode: string): string {
  return activeFaceOf(storedCode, sideOf(table));
}

export function activeCardOf(table: UnoTable, storedCode: string): UnoCard | null {
  return parseUnoCard(activeCodeOf(table, storedCode));
}

export function openCardOf(table: UnoTable): UnoCard {
  const top = activeCardOf(table, table.discardPile[table.discardPile.length - 1]);
  if (!top) throw illegal('INVALID_CARD', 'The open card is not a known card.');
  return top;
}

export function handOf(table: UnoTable, playerId: string): string[] {
  return table.hands[playerId] ?? [];
}

export function activeHandOf(table: UnoTable, playerId: string): string[] {
  return handOf(table, playerId).map((code) => activeCodeOf(table, code));
}

export function activeCardsOf(table: UnoTable, playerId: string): UnoCard[] {
  return handOf(table, playerId).flatMap((code) => {
    const card = activeCardOf(table, code);
    return card ? [card] : [];
  });
}

export function withHand(table: UnoTable, playerId: string, hand: string[]): UnoTable {
  return { ...table, hands: { ...table.hands, [playerId]: hand } };
}

export function currentPlayerId(table: UnoTable): string | null {
  return table.seats[table.turnSeat] ?? null;
}

export function seatIndexAt(
  seatCount: number,
  from: number,
  direction: UnoDirection,
  steps: number
): number {
  return (((from + direction * steps) % seatCount) + seatCount) % seatCount;
}

export function playerAtSteps(table: UnoTable, steps: number): string {
  return table.seats[seatIndexAt(table.seats.length, table.turnSeat, table.direction, steps)];
}

export function advanceTurn(table: UnoTable, steps: number): UnoTable {
  return {
    ...table,
    turnSeat: seatIndexAt(table.seats.length, table.turnSeat, table.direction, steps),
  };
}

export function removeFirst(codes: readonly string[], code: string): string[] {
  const index = codes.indexOf(code);
  return index < 0 ? [...codes] : [...codes.slice(0, index), ...codes.slice(index + 1)];
}

export function withoutPlayer(playerIds: readonly string[], playerId: string): string[] {
  return playerIds.filter((id) => id !== playerId);
}
