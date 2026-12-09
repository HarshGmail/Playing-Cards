import { HAND_SIZE, type Card, type Rank, type Suit } from '@/lib/cards/card';
import { isPureRun } from '@/lib/cards/melds';
import {
  buildShoe,
  isPrintedJoker,
  parseShowdownCard,
  type ShowdownCardCode,
} from '@/lib/cards/showdownCards';
import { findDeclaration } from '@/lib/cards/score';
import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import type { LeastCountTable } from './table';

export const DECK_COPIES = 2;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

export interface DeckPiles {
  closedDeck: ShowdownCardCode[];
  openPile: ShowdownCardCode[];
  reshuffled: boolean;
}

export function shoeFor(): ShowdownCardCode[] {
  return buildShoe(DECK_COPIES).filter((code) => !isPrintedJoker(code));
}

export function cardsDealtFor(seatCount: number): number {
  return HAND_SIZE * seatCount;
}

export function cardOf(code: ShowdownCardCode): Card {
  const parsed = parseShowdownCard(code);
  return { rank: parsed.rank as Rank, suit: parsed.suit as Suit };
}

export function topCard(pile: readonly ShowdownCardCode[]): ShowdownCardCode | null {
  return pile.length > 0 ? pile[pile.length - 1] : null;
}

export function turnPlayerOf(table: LeastCountTable): string {
  return table.seats[table.turnSeat];
}

export function nextSeatOf(table: LeastCountTable): number {
  return (table.turnSeat + 1) % table.seats.length;
}

export function laidRunOf(table: LeastCountTable, playerId: string): ShowdownCardCode[] | null {
  return table.laidRuns[playerId] ?? null;
}

export function removeCard(
  cards: readonly ShowdownCardCode[],
  card: ShowdownCardCode
): ShowdownCardCode[] {
  const index = cards.indexOf(card);
  return [...cards.slice(0, index), ...cards.slice(index + 1)];
}

export function removeCards(
  cards: readonly ShowdownCardCode[],
  removed: readonly ShowdownCardCode[]
): ShowdownCardCode[] {
  const removedSet = new Set(removed);
  return cards.filter((card) => !removedSet.has(card));
}

export function handsWith(
  hands: Record<string, ShowdownCardCode[]>,
  playerId: string,
  hand: ShowdownCardCode[]
): Record<string, ShowdownCardCode[]> {
  return { ...hands, [playerId]: hand };
}

export function isPureRunCodes(codes: readonly ShowdownCardCode[]): boolean {
  return isPureRun(codes.map(cardOf));
}

export function pureRunsIn(hand: readonly ShowdownCardCode[]): ShowdownCardCode[][] {
  const runs: ShowdownCardCode[][] = [];
  for (let a = 0; a < hand.length; a += 1)
    for (let b = a + 1; b < hand.length; b += 1)
      for (let c = b + 1; c < hand.length; c += 1)
        for (let d = c + 1; d < hand.length; d += 1) {
          const cards = [hand[a], hand[b], hand[c], hand[d]];
          if (isPureRunCodes(cards)) runs.push(cards);
        }
  return runs;
}

export function mustLayRun(table: LeastCountTable, playerId: string): boolean {
  return laidRunOf(table, playerId) === null && pureRunsIn(table.hands[playerId]).length > 0;
}

export function canDeclare(hand: readonly ShowdownCardCode[], wildRank: Rank): boolean {
  return findDeclaration(hand.map(cardOf), wildRank) !== null;
}

export function canShowNow(table: LeastCountTable): boolean {
  if (table.reveal || table.stage !== 'draw') return false;
  const turnPlayer = turnPlayerOf(table);
  return (
    laidRunOf(table, turnPlayer) !== null && canDeclare(table.hands[turnPlayer], table.tipluRank)
  );
}

export function isClosedDrawAvailable(
  closedDeck: readonly ShowdownCardCode[],
  openPile: readonly ShowdownCardCode[]
): boolean {
  return closedDeck.length > 0 || openPile.length > 1;
}

export function drawableDeck(
  piles: Pick<LeastCountTable, 'closedDeck' | 'openPile'>,
  randomBelow: RandomBelow
): DeckPiles {
  if (piles.closedDeck.length > 0 || piles.openPile.length <= 1) {
    return { closedDeck: piles.closedDeck, openPile: piles.openPile, reshuffled: false };
  }
  const keptOpenCard = piles.openPile[piles.openPile.length - 1];
  return {
    closedDeck: fisherYatesShuffle(piles.openPile.slice(0, -1), randomBelow),
    openPile: [keptOpenCard],
    reshuffled: true,
  };
}
