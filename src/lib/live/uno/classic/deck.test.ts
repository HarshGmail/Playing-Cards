import { describe, expect, it } from 'vitest';
import { UNO_COLOURS } from '../core/cards';
import { buildClassicDeck } from './deck';

function countOf(deck: string[], code: string): number {
  return deck.filter((card) => card === code).length;
}

describe('buildClassicDeck', () => {
  const deck = buildClassicDeck();

  it('holds the 108 cards of classic UNO', () => {
    expect(deck).toHaveLength(108);
  });

  it('holds one zero and two of each 1-9 in every colour', () => {
    for (const colour of UNO_COLOURS) {
      const letter = colour[0].toUpperCase();
      expect(countOf(deck, `${letter}0`)).toBe(1);
      for (let value = 1; value <= 9; value += 1) {
        expect(countOf(deck, `${letter}${value}`)).toBe(2);
      }
    }
  });

  it('holds two each of Draw Two, Reverse and Skip in every colour', () => {
    for (const colour of UNO_COLOURS) {
      const letter = colour[0].toUpperCase();
      for (const symbol of ['D', 'R', 'S']) {
        expect(countOf(deck, `${letter}${symbol}`)).toBe(2);
      }
    }
  });

  it('holds four Wilds and four Wild Draw Fours', () => {
    expect(countOf(deck, 'W')).toBe(4);
    expect(countOf(deck, 'W4')).toBe(4);
  });
});
