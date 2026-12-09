import type { UnoDirection } from '../core/types';
import type { NoMercyTable } from './types';

export function isEliminated(table: NoMercyTable, playerId: string): boolean {
  return table.eliminated[playerId] !== undefined;
}

export function activePlayerIds(table: NoMercyTable): string[] {
  return table.seats.filter((playerId) => !isEliminated(table, playerId));
}

export function nextActivePlayer(
  table: NoMercyTable,
  fromId: string,
  direction: UnoDirection,
  steps: number
): string {
  const seatCount = table.seats.length;
  let seat = table.seats.indexOf(fromId);
  let remaining = steps;
  while (remaining > 0) {
    seat = (seat + direction + seatCount) % seatCount;
    if (!isEliminated(table, table.seats[seat])) remaining -= 1;
  }
  return table.seats[seat];
}

export function withTurn(table: NoMercyTable, playerId: string): NoMercyTable {
  return { ...table, turnSeat: table.seats.indexOf(playerId) };
}

export function flipped(direction: UnoDirection): UnoDirection {
  return direction === 1 ? -1 : 1;
}
