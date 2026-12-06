import { describe, expect, it } from 'vitest';
import {
  buildShoe,
  CARDS_PER_DECK,
  isJoker,
  isPrintedJoker,
  isSevenOfHearts,
  parseShowdownCard,
  PRINTED_JOKER_RANK,
  showdownCardLabel,
  showdownCardPoints,
  showdownHandTotal,
  sortShowdownHand,
} from './showdownCards';

describe('buildShoe', () => {
  it('builds 52 cards plus 2 printed jokers per deck', () => {
    const shoe = buildShoe(1);
    expect(CARDS_PER_DECK).toBe(54);
    expect(shoe).toHaveLength(54);
    expect(shoe.filter(isPrintedJoker)).toHaveLength(2);
    expect(new Set(shoe).size).toBe(54);
  });

  it('gives every physical card a distinct code across decks', () => {
    const shoe = buildShoe(2);
    expect(shoe).toHaveLength(108);
    expect(new Set(shoe).size).toBe(108);
    expect(shoe.filter((code) => code.startsWith('9D.'))).toEqual(['9D.0', '9D.1']);
  });
});

describe('card values', () => {
  it('scores A as 1, faces as 10 and number cards at face value', () => {
    expect(showdownCardPoints('AS.0', null)).toBe(1);
    expect(showdownCardPoints('TS.0', null)).toBe(10);
    expect(showdownCardPoints('KD.0', null)).toBe(10);
    expect(showdownCardPoints('4C.0', null)).toBe(4);
  });

  it('makes every card of the open joker rank, and printed jokers, worth 0', () => {
    expect(showdownHandTotal(['8S.0', '8H.0', '8C.0'], '8')).toBe(0);
    expect(showdownHandTotal(['8S.0', '8H.0', '4C.0', '4D.0'], '8')).toBe(8);
    expect(showdownCardPoints('X1.0', '8')).toBe(0);
  });

  it('counts only printed jokers when the open joker is a printed joker', () => {
    expect(isJoker('X2.0', PRINTED_JOKER_RANK)).toBe(true);
    expect(isJoker('8S.0', PRINTED_JOKER_RANK)).toBe(false);
    expect(showdownHandTotal(['X1.0', '8S.0'], PRINTED_JOKER_RANK)).toBe(8);
  });
});

describe('card helpers', () => {
  it('parses codes and labels them', () => {
    expect(parseShowdownCard('TH.1')).toEqual({ code: 'TH.1', rank: 'T', suit: 'H', deck: 1 });
    expect(parseShowdownCard('X2.0').suit).toBeNull();
    expect(showdownCardLabel('TH.1')).toBe('10♥');
    expect(showdownCardLabel('X1.0')).toBe('JOKER');
    expect(isSevenOfHearts('7H.1')).toBe(true);
    expect(isSevenOfHearts('7D.0')).toBe(false);
  });

  it('sorts by suit then rank with printed jokers last', () => {
    expect(sortShowdownHand(['X1.0', 'KH.0', '2S.0', 'AH.0'])).toEqual([
      '2S.0',
      'AH.0',
      'KH.0',
      'X1.0',
    ]);
  });
});
