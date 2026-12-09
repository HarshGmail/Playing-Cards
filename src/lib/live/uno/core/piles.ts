import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import type { UnoTable } from './types';

export interface UnoPiles {
  drawPile: string[];
  discardPile: string[];
}

export interface UnoDrawResult extends UnoPiles {
  code: string | null;
  reshuffled: boolean;
}

export function reshuffleDiscard(piles: UnoPiles, randomBelow: RandomBelow): UnoPiles & { reshuffled: boolean } {
  const recycled = piles.discardPile.slice(0, -1);
  if (recycled.length === 0) return { ...piles, reshuffled: false };
  return {
    drawPile: fisherYatesShuffle(recycled, randomBelow),
    discardPile: piles.discardPile.slice(-1),
    reshuffled: true,
  };
}

export function drawOne(piles: UnoPiles, randomBelow: RandomBelow): UnoDrawResult {
  const ready =
    piles.drawPile.length > 0 ? { ...piles, reshuffled: false } : reshuffleDiscard(piles, randomBelow);
  const [code, ...rest] = ready.drawPile;
  return {
    code: code ?? null,
    drawPile: code === undefined ? [] : rest,
    discardPile: ready.discardPile,
    reshuffled: ready.reshuffled,
  };
}

export function drawCards(
  table: UnoTable,
  playerId: string,
  count: number,
  randomBelow: RandomBelow
): { drawn: string[]; piles: UnoPiles; reshuffled: boolean } {
  let piles: UnoPiles = { drawPile: table.drawPile, discardPile: table.discardPile };
  const drawn: string[] = [];
  let reshuffled = false;
  for (let index = 0; index < count; index += 1) {
    const result = drawOne(piles, randomBelow);
    reshuffled = reshuffled || result.reshuffled;
    piles = { drawPile: result.drawPile, discardPile: result.discardPile };
    if (result.code === null) break;
    drawn.push(result.code);
  }
  return { drawn, piles, reshuffled };
}

export function turnPileOver(codes: readonly string[]): string[] {
  return [...codes].reverse();
}

export function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}
