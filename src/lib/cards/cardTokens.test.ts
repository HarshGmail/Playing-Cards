import { describe, expect, it } from 'vitest';
import { parseCardToken, parseCardsBlock } from './cardTokens';

describe('parseCardToken', () => {
  it('maps rank and suit symbols to showdown card codes', () => {
    expect(parseCardToken('Q♠')).toBe('QS.0');
    expect(parseCardToken('7♥')).toBe('7H.0');
    expect(parseCardToken('A♣')).toBe('AC.0');
    expect(parseCardToken('J♦')).toBe('JD.0');
  });

  it('maps 10 to the T rank code', () => {
    expect(parseCardToken('10♦')).toBe('TD.0');
  });

  it('maps the Joker notation to a printed joker', () => {
    expect(parseCardToken('Joker')).toBe('X1.0');
  });

  it('returns null for anything that is not card notation', () => {
    expect(parseCardToken('11♠')).toBeNull();
    expect(parseCardToken('1♠')).toBeNull();
    expect(parseCardToken('Q')).toBeNull();
    expect(parseCardToken('Q-S')).toBeNull();
    expect(parseCardToken('A 2 3')).toBeNull();
    expect(parseCardToken('joker')).toBeNull();
    expect(parseCardToken('')).toBeNull();
  });
});

describe('parseCardsBlock', () => {
  it('splits the first line into card tokens and keeps the second line as caption', () => {
    expect(parseCardsBlock('7♦ 8♦ 9♦\nA sequence of the same suit')).toEqual({
      tokens: [
        { text: '7♦', code: '7D.0' },
        { text: '8♦', code: '8D.0' },
        { text: '9♦', code: '9D.0' },
      ],
      caption: 'A sequence of the same suit',
    });
  });

  it('returns no caption when there is only a card line', () => {
    expect(parseCardsBlock('Q♠ Q♥\n')).toEqual({
      tokens: [
        { text: 'Q♠', code: 'QS.0' },
        { text: 'Q♥', code: 'QH.0' },
      ],
      caption: null,
    });
  });

  it('keeps unknown tokens with a null code so they can render as text', () => {
    const block = parseCardsBlock('Z? 5♣');
    expect(block.tokens).toEqual([
      { text: 'Z?', code: null },
      { text: '5♣', code: '5C.0' },
    ]);
  });

  it('tolerates extra whitespace and an empty block', () => {
    expect(parseCardsBlock('   ').tokens).toEqual([]);
    expect(parseCardsBlock('  K♥   ').tokens).toEqual([{ text: 'K♥', code: 'KH.0' }]);
  });
});
