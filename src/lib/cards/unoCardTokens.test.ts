import { describe, expect, it } from 'vitest';
import { parseUnoCardToken, parseUnoCardsBlock } from './unoCardTokens';

function regularFace(code: string) {
  return { text: code, kind: 'face', code, liar: false, centre: null, label: null };
}

function liarsFace(text: string, code: string) {
  return { text, kind: 'face', code, liar: true, centre: null, label: null };
}

describe('parseUnoCardToken', () => {
  it('maps classic engine codes to face tokens', () => {
    expect(parseUnoCardToken('R7')).toEqual(regularFace('R7'));
    expect(parseUnoCardToken('BD')).toEqual(regularFace('BD'));
    expect(parseUnoCardToken('GR')).toEqual(regularFace('GR'));
    expect(parseUnoCardToken('YS')).toEqual(regularFace('YS'));
    expect(parseUnoCardToken('W')).toEqual(regularFace('W'));
    expect(parseUnoCardToken('W4')).toEqual(regularFace('W4'));
  });

  it('maps No Mercy and Flip dark side codes to face tokens', () => {
    expect(parseUnoCardToken('RF')).toEqual(regularFace('RF'));
    expect(parseUnoCardToken('WR4')).toEqual(regularFace('WR4'));
    expect(parseUnoCardToken('PV')).toEqual(regularFace('PV'));
    expect(parseUnoCardToken('WD')).toEqual(regularFace('WD'));
  });

  it('strips the Liar prefix and marks the card as a Liar card', () => {
    expect(parseUnoCardToken('LR5')).toEqual(liarsFace('LR5', 'R5'));
    expect(parseUnoCardToken('LBD')).toEqual(liarsFace('LBD', 'BD'));
    expect(parseUnoCardToken('LW4')).toEqual(liarsFace('LW4', 'W4'));
  });

  it('draws the Wild Liar\'s Challenge as a marked wild with a question mark', () => {
    expect(parseUnoCardToken('WL')).toEqual({
      text: 'WL',
      kind: 'face',
      code: 'W',
      liar: true,
      centre: '?',
      label: "Wild Liar's Challenge",
    });
  });

  it('maps back to the card back', () => {
    expect(parseUnoCardToken('back')).toEqual({ text: 'back', kind: 'back' });
  });

  it('maps a Flip card to its light and dark faces', () => {
    expect(parseUnoCardToken('R7/P7')).toEqual({ text: 'R7/P7', kind: 'flip', light: 'R7', dark: 'P7' });
    expect(parseUnoCardToken('W2/WD')).toEqual({ text: 'W2/WD', kind: 'flip', light: 'W2', dark: 'WD' });
  });

  it('keeps anything that is not UNO notation as unknown', () => {
    for (const text of ['X1', 'R10', 'RX', 'r7', 'LX5', 'LW99', 'Z?', 'Q♠', 'R7/X1', 'R7/P7/B1', 'R7/', '/', 'LR5/P5']) {
      expect(parseUnoCardToken(text), text).toEqual({ text, kind: 'unknown' });
    }
  });
});

describe('parseUnoCardsBlock', () => {
  it('splits the first line into tokens and keeps the second line as caption', () => {
    expect(parseUnoCardsBlock('R7 BD\nA caption')).toEqual({
      tokens: [regularFace('R7'), regularFace('BD')],
      caption: 'A caption',
    });
  });

  it('keeps unknown tokens in place so they can render as text', () => {
    expect(parseUnoCardsBlock('back Z?').tokens).toEqual([
      { text: 'back', kind: 'back' },
      { text: 'Z?', kind: 'unknown' },
    ]);
  });

  it('returns no tokens and no caption for an empty block', () => {
    expect(parseUnoCardsBlock('  ')).toEqual({ tokens: [], caption: null });
  });
});
