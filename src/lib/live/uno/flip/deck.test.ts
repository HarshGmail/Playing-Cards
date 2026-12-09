import { describe, expect, it } from 'vitest';
import { parseUnoCard, UNO_COLOURS, UNO_DARK_COLOURS, type UnoCard, type UnoCardKind } from '../core/cards';
import { FACE_SEPARATOR } from '../core/faces';
import {
  buildFlipDeck,
  FLIP_CARD_COUNT,
  FLIP_DARK_COLOUR_FOR,
  FLIP_FACE_PAIRS,
} from './deck';

const LIGHT_KIND_FOR_DARK: Partial<Record<UnoCardKind, UnoCardKind>> = {
  'draw-one': 'draw-five',
  reverse: 'reverse',
  skip: 'skip-everyone',
  flip: 'flip',
  wild: 'wild',
  'wild-draw-two': 'wild-draw-color',
};

function cardsOf(side: 'light' | 'dark'): UnoCard[] {
  return FLIP_FACE_PAIRS.map((pair) => {
    const card = parseUnoCard(side === 'light' ? pair.light : pair.dark);
    if (!card) throw new Error(`unknown card on the ${side} side`);
    return card;
  });
}

function countBy(cards: UnoCard[], keyOf: (card: UnoCard) => string): Record<string, number> {
  return cards.reduce<Record<string, number>>((counts, card) => {
    const key = keyOf(card);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

describe('UNO Flip deck', () => {
  it('has 112 double-sided cards, each stored as its Light Side and its Dark Side', () => {
    expect(FLIP_FACE_PAIRS).toHaveLength(FLIP_CARD_COUNT);
    expect(buildFlipDeck()).toHaveLength(FLIP_CARD_COUNT);
    for (const code of buildFlipDeck()) {
      expect(code.split(FACE_SEPARATOR)).toHaveLength(2);
    }
  });

  it('gives every face a valid code', () => {
    for (const pair of FLIP_FACE_PAIRS) {
      expect(parseUnoCard(pair.light), pair.light).not.toBeNull();
      expect(parseUnoCard(pair.dark), pair.dark).not.toBeNull();
    }
  });

  it('puts 72 number cards and 40 action or wild cards on the Light Side, as the rules table says', () => {
    const light = cardsOf('light');
    const lightNumbers = light.filter((card) => card.kind === 'number');
    expect(lightNumbers).toHaveLength(72);
    expect(lightNumbers.every((card) => UNO_COLOURS.includes(card.colour as never))).toBe(true);
    expect(countBy(light, (card) => card.kind)).toEqual({
      number: 72,
      'draw-one': 8,
      reverse: 8,
      skip: 8,
      flip: 8,
      wild: 4,
      'wild-draw-two': 4,
    });
  });

  it('puts 72 number cards and 40 action or wild cards on the Dark Side, as the rules table says', () => {
    const dark = cardsOf('dark');
    const darkNumbers = dark.filter((card) => card.kind === 'number');
    expect(darkNumbers).toHaveLength(72);
    expect(darkNumbers.every((card) => UNO_DARK_COLOURS.includes(card.colour as never))).toBe(true);
    expect(countBy(dark, (card) => card.kind)).toEqual({
      number: 72,
      'draw-five': 8,
      reverse: 8,
      'skip-everyone': 8,
      flip: 8,
      wild: 4,
      'wild-draw-color': 4,
    });
  });

  it('pairs each Light colour with one fixed Dark colour, and keeps the value of number cards', () => {
    for (const pair of FLIP_FACE_PAIRS) {
      const light = parseUnoCard(pair.light);
      const dark = parseUnoCard(pair.dark);
      if (light?.colour) expect(dark?.colour).toBe(FLIP_DARK_COLOUR_FOR[light.colour as never]);
      if (light?.kind === 'number') expect(dark?.value).toBe(light.value);
    }
    expect(FLIP_DARK_COLOUR_FOR).toEqual({ red: 'pink', yellow: 'teal', green: 'orange', blue: 'purple' });
  });

  it('pairs each Light action with its Dark counterpart', () => {
    for (const pair of FLIP_FACE_PAIRS) {
      const light = parseUnoCard(pair.light);
      const dark = parseUnoCard(pair.dark);
      if (!light || light.kind === 'number') continue;
      expect(dark?.kind, `${pair.light}/${pair.dark}`).toBe(LIGHT_KIND_FOR_DARK[light.kind]);
    }
  });

  it('keeps each pair as one physical card with two sides, stored in deck order', () => {
    expect(buildFlipDeck()).toEqual(FLIP_FACE_PAIRS.map((pair) => `${pair.light}/${pair.dark}`));
  });
});
