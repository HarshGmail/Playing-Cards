import type { RandomBelow } from '@/lib/cards/shuffle';
import { parseUnoCard, type UnoCard, type UnoColour } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import { drawCards } from '../core/piles';
import { currentPlayerId, handOf, illegal, seatIndexAt, withoutPlayer } from '../core/table';
import type { UnoEffect } from '../core/types';
import { faceCardOf, isLiarsCardCode, isWildLiarsChallenge } from './cards';
import type { LiarsHandEffect, LiarsTable } from './types';

export function setHand(table: LiarsTable, playerId: string, hand: string[]): LiarsTable {
  return { ...table, hands: { ...table.hands, [playerId]: hand } };
}

export function seatOf(table: LiarsTable, playerId: string): number {
  return table.seats.indexOf(playerId);
}

export function stepTurn(table: LiarsTable, steps: number): LiarsTable {
  return {
    ...table,
    turnSeat: seatIndexAt(table.seats.length, table.turnSeat, table.direction, steps),
  };
}

export function turnAfter(table: LiarsTable, playerId: string, steps: number, direction: 1 | -1): number {
  return seatIndexAt(table.seats.length, seatOf(table, playerId), direction, steps);
}

export function playerAfter(table: LiarsTable, playerId: string, steps: number): string {
  return table.seats[turnAfter(table, playerId, steps, table.direction)];
}

export function openCardOf(table: LiarsTable): UnoCard {
  const card = faceCardOf(table.openFace);
  if (!card) throw illegal('INVALID_CARD', 'The open card is not a known card.');
  return card;
}

export function isLiarsRoundOver(table: LiarsTable): boolean {
  return table.winnerId !== null && table.claim === null;
}

export function reshuffleEffects(reshuffled: boolean): UnoEffect[] {
  return reshuffled ? ['reshuffle'] : [];
}

export function dealTo(
  table: LiarsTable,
  playerId: string,
  count: number,
  randomBelow: RandomBelow
): { table: LiarsTable; reshuffled: boolean } {
  const dealt = drawCards(table, playerId, count, randomBelow);
  return {
    table: {
      ...setHand(table, playerId, [...handOf(table, playerId), ...dealt.drawn]),
      drawPile: dealt.piles.drawPile,
      discardPile: dealt.piles.discardPile,
      unoCalled: withoutPlayer(table.unoCalled, playerId),
    },
    reshuffled: dealt.reshuffled,
  };
}

export function passHandsAlong(table: LiarsTable): LiarsTable {
  const hands = { ...table.hands };
  table.seats.forEach((playerId, seat) => {
    const next = table.seats[seatIndexAt(table.seats.length, seat, table.direction, 1)];
    hands[next] = table.hands[playerId] ?? [];
  });
  return { ...table, hands };
}

export function swapHands(table: LiarsTable, first: string, second: string): LiarsTable {
  return {
    ...table,
    hands: {
      ...table.hands,
      [first]: handOf(table, second),
      [second]: handOf(table, first),
    },
  };
}

export function applyHandEffect(
  table: LiarsTable,
  playedById: string,
  effect: LiarsHandEffect | null
): LiarsTable {
  if (!effect) return table;
  if (effect.type === 'pass-hands') return passHandsAlong(table);
  return swapHands(table, playedById, effect.withPlayerId);
}

export function handEffectEvents(effect: LiarsHandEffect | null): UnoEffect[] {
  if (!effect) return [];
  return effect.type === 'pass-hands' ? ['hands-passed'] : ['hands-swapped'];
}

export function isPlayableNow(code: string, table: LiarsTable): boolean {
  if (isLiarsCardCode(code) || isWildLiarsChallenge(code)) return true;
  const card = parseUnoCard(code);
  return card !== null && matchesOpenCard(card, openCardOf(table), table.activeColour);
}
