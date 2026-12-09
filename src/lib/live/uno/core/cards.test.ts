import { describe, expect, it } from 'vitest';
import { buildClassicDeck } from '../classic/deck';
import {
  actionCode,
  cardPoints,
  handPoints,
  numberCode,
  parseUnoCard,
  unoCardCode,
  wildCode,
  type UnoCard,
} from './cards';
import { matchOf, matchesOpenCard } from './matching';

const RED_FIVE: UnoCard = { kind: 'number', colour: 'red', value: 5 };

describe('UNO card codes', () => {
  it('round-trips every card of the classic deck', () => {
    for (const code of buildClassicDeck()) {
      const card = parseUnoCard(code);
      expect(card, code).not.toBeNull();
      expect(card && unoCardCode(card)).toBe(code);
    }
  });

  it('builds compact two-character codes', () => {
    expect(numberCode('red', 7)).toBe('R7');
    expect(actionCode('blue', 'draw-two')).toBe('BD');
    expect(actionCode('green', 'reverse')).toBe('GR');
    expect(actionCode('yellow', 'skip')).toBe('YS');
    expect(wildCode('wild')).toBe('W');
    expect(wildCode('wild-draw-four')).toBe('W4');
  });

  it('rejects codes that are not cards', () => {
    for (const code of ['', 'X1', 'R10', 'W5', 'RX', 'r7']) {
      expect(parseUnoCard(code), code).toBeNull();
    }
  });

  it('scores number cards at face value and actions and wilds at fixed points', () => {
    expect(cardPoints({ kind: 'number', colour: 'green', value: 0 })).toBe(0);
    expect(cardPoints({ kind: 'number', colour: 'green', value: 9 })).toBe(9);
    expect(cardPoints({ kind: 'skip', colour: 'blue', value: null })).toBe(20);
    expect(cardPoints({ kind: 'reverse', colour: 'blue', value: null })).toBe(20);
    expect(cardPoints({ kind: 'draw-two', colour: 'blue', value: null })).toBe(20);
    expect(cardPoints({ kind: 'wild', colour: null, value: null })).toBe(50);
    expect(cardPoints({ kind: 'wild-draw-four', colour: null, value: null })).toBe(50);
  });

  it('sums a hand of codes into points', () => {
    expect(handPoints(['R7', 'BS', 'W', 'W4'])).toBe(7 + 20 + 50 + 50);
    expect(handPoints([])).toBe(0);
  });
});

describe('matching', () => {
  it('matches by colour, by number and by symbol', () => {
    expect(matchOf({ kind: 'number', colour: 'red', value: 9 }, RED_FIVE, 'red')).toBe('colour');
    expect(matchOf({ kind: 'number', colour: 'blue', value: 5 }, RED_FIVE, 'red')).toBe('number');
    const blueSkip: UnoCard = { kind: 'skip', colour: 'blue', value: null };
    const redSkip: UnoCard = { kind: 'skip', colour: 'red', value: null };
    expect(matchOf(blueSkip, redSkip, 'red')).toBe('symbol');
  });

  it('matches nothing when colour, number and symbol all differ', () => {
    expect(matchOf({ kind: 'number', colour: 'blue', value: 2 }, RED_FIVE, 'red')).toBeNull();
    expect(matchOf({ kind: 'skip', colour: 'blue', value: null }, RED_FIVE, 'red')).toBeNull();
  });

  it('uses the active colour, not the open card colour, after a wild', () => {
    const openWild: UnoCard = { kind: 'wild', colour: null, value: null };
    expect(matchesOpenCard({ kind: 'number', colour: 'green', value: 3 }, openWild, 'green')).toBe(
      true
    );
    expect(matchesOpenCard({ kind: 'number', colour: 'green', value: 3 }, openWild, 'blue')).toBe(
      false
    );
  });

  it('always accepts a wild card for matching', () => {
    expect(
      matchesOpenCard({ kind: 'wild-draw-four', colour: null, value: null }, RED_FIVE, 'red')
    ).toBe(true);
  });
});
