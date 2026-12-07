import { describe, expect, it } from 'vitest';
import { compactCardTotal, compactCards, expandCompactCards, toCompactCard } from './compactCards';
import { buildShoe, PRINTED_JOKER_RANK, showdownHandTotal } from './showdownCards';

const SHOE_COMPACT_LENGTH = 108;

describe('toCompactCard', () => {
  it('drops the deck copy index and keeps rank, suit or printed joker', () => {
    expect(toCompactCard('9D.0')).toBe('9D');
    expect(toCompactCard('TS.3')).toBe('TS');
    expect(toCompactCard('X2.1')).toBe('X2');
  });
});

describe('compactCards and expandCompactCards', () => {
  it('round trips a shoe back to its face codes', () => {
    const shoe = buildShoe(2);
    const expanded = expandCompactCards(compactCards(shoe));
    expect(expanded).toEqual(shoe.map(toCompactCard));
  });

  it('writes a 54-card deck as 108 characters', () => {
    const deck = buildShoe(1);
    expect(deck).toHaveLength(54);
    expect(compactCards(deck)).toHaveLength(SHOE_COMPACT_LENGTH);
  });

  it('keeps identical cards from different decks as repeated codes', () => {
    expect(expandCompactCards(compactCards(['9D.0', '9D.1']))).toEqual(['9D', '9D']);
  });

  it('expands an empty string to no cards', () => {
    expect(expandCompactCards('')).toEqual([]);
  });
});

describe('compactCardTotal', () => {
  it('scores a hand with the same totals as the card-code hand', () => {
    const hand = ['AS.0', 'TH.0', 'KD.0', '5C.0', 'X1.0'];
    const compact = compactCards(hand);
    expect(compactCardTotal(compact, 'Q')).toBe(showdownHandTotal(hand, 'Q'));
    expect(compactCardTotal(compact, 'Q')).toBe(26);
  });

  it('scores every card of the jokerRank as zero', () => {
    expect(compactCardTotal('QHKS', 'Q')).toBe(10);
    expect(compactCardTotal('9H7C', '9')).toBe(7);
  });

  it('scores printed jokers as zero', () => {
    expect(compactCardTotal('X1X2', PRINTED_JOKER_RANK)).toBe(0);
  });

  it('totals an empty string as zero', () => {
    expect(compactCardTotal('', '9')).toBe(0);
  });
});
