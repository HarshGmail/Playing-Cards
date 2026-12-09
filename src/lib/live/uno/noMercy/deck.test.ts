import { describe, expect, it } from 'vitest';
import { parseUnoCard } from '../core/cards';
import { buildNoMercyDeck, NO_MERCY_DECK_SIZE } from './deck';

function countOf(deck: string[], code: string): number {
  return deck.filter((entry) => entry === code).length;
}

describe('UNO No Mercy deck', () => {
  const deck = buildNoMercyDeck();

  it('holds 168 cards', () => {
    expect(deck).toHaveLength(NO_MERCY_DECK_SIZE);
    expect(NO_MERCY_DECK_SIZE).toBe(168);
  });

  it('holds two of each number 0 to 9 in every colour', () => {
    for (const colour of ['R', 'Y', 'G', 'B']) {
      for (let value = 0; value <= 9; value += 1) {
        expect(countOf(deck, `${colour}${value}`)).toBe(2);
      }
    }
  });

  it('holds two of each coloured action card in every colour', () => {
    for (const colour of ['R', 'Y', 'G', 'B']) {
      for (const symbol of ['D', 'F', 'S', 'E', 'R', 'A']) {
        expect(countOf(deck, `${colour}${symbol}`)).toBe(2);
      }
    }
  });

  it('holds ten of each wild card and no plain wild', () => {
    for (const wild of ['WR4', 'W6', 'W10', 'WC']) {
      expect(countOf(deck, wild)).toBe(10);
    }
    expect(countOf(deck, 'W')).toBe(0);
    expect(countOf(deck, 'W4')).toBe(0);
  });

  it('parses every card', () => {
    expect(deck.every((code) => parseUnoCard(code) !== null)).toBe(true);
  });
});
