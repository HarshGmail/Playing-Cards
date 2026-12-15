import { describe, expect, it } from 'vitest';
import {
  insertionIndexAtX,
  moveCardBetweenRows,
  PHONE_HAND_ROW_CAPACITY,
  replaceHandRow,
  rowIndexAtY,
  splitHandIntoRows,
} from './handRows';

const TWELVE_CARDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'];
const EIGHT_CARDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CAPACITY_SIX = 6;

const CARD_WIDTH_REM = 3.4;
const REM_PX = 16;
const PHONE_OVERLAP_PX = 16;
const IPHONE_16_WIDTH_PX = 393;
const PAGE_GUTTER_PX = 16;
const HAND_WRAPPER_PADDING_PX = 16;

function rowWidthPx(cardCount: number): number {
  const cardWidthPx = CARD_WIDTH_REM * REM_PX;
  return cardWidthPx + (cardCount - 1) * (cardWidthPx - PHONE_OVERLAP_PX);
}

describe('splitHandIntoRows', () => {
  it('keeps a hand that fits in one row', () => {
    expect(splitHandIntoRows(['a', 'b', 'c'], 7)).toEqual([['a', 'b', 'c']]);
  });

  it('keeps a hand exactly at capacity in one row', () => {
    expect(splitHandIntoRows(['a', 'b', 'c', 'd', 'e', 'f', 'g'], 7)).toEqual([
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    ]);
  });

  it('splits an exact multiple into equal rows', () => {
    expect(splitHandIntoRows([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 9)).toEqual([
      [1, 2, 3, 4, 5, 6],
      [7, 8, 9, 10, 11, 12],
    ]);
  });

  it('gives the first row the extra card when the count is odd', () => {
    expect(splitHandIntoRows([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 9)).toEqual([
      [1, 2, 3, 4, 5, 6],
      [7, 8, 9, 10, 11],
    ]);
  });

  it('returns no rows for an empty hand', () => {
    expect(splitHandIntoRows([], 7)).toEqual([]);
  });

  it('does not return the input array itself', () => {
    const cards = ['a', 'b'];
    expect(splitHandIntoRows(cards, 7)[0]).not.toBe(cards);
  });
});

describe('replaceHandRow', () => {
  it('swaps one row for its reordered cards and flattens the hand', () => {
    expect(
      replaceHandRow(
        [
          ['a', 'b'],
          ['c', 'd'],
        ],
        1,
        ['d', 'c']
      )
    ).toEqual(['a', 'b', 'd', 'c']);
  });
});

describe('phone hand row capacity', () => {
  it('fits six cards in one row inside the iPhone 16 width', () => {
    const availableWidthPx = IPHONE_16_WIDTH_PX - 2 * PAGE_GUTTER_PX - HAND_WRAPPER_PADDING_PX;
    expect(PHONE_HAND_ROW_CAPACITY).toBe(6);
    expect(rowWidthPx(PHONE_HAND_ROW_CAPACITY)).toBeCloseTo(246.4);
    expect(rowWidthPx(PHONE_HAND_ROW_CAPACITY)).toBeLessThanOrEqual(availableWidthPx);
  });
});

describe('moveCardBetweenRows', () => {
  it('moves a card to a new position inside its own row and keeps row sizes', () => {
    const moved = moveCardBetweenRows(TWELVE_CARDS, 'a', 0, 0, 2, CAPACITY_SIX);
    expect(moved).toEqual(['b', 'c', 'a', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']);
    expect(splitHandIntoRows(moved, CAPACITY_SIX).map((row) => row.length)).toEqual([6, 6]);
  });

  it('pushes the full target row rightmost card to the end of the source row', () => {
    const moved = moveCardBetweenRows(TWELVE_CARDS, 'g', 1, 0, 1, CAPACITY_SIX);
    expect(moved).toEqual(['a', 'g', 'b', 'c', 'd', 'e', 'h', 'i', 'j', 'k', 'l', 'f']);
    expect(splitHandIntoRows(moved, CAPACITY_SIX)).toEqual([
      ['a', 'g', 'b', 'c', 'd', 'e'],
      ['h', 'i', 'j', 'k', 'l', 'f'],
    ]);
  });

  it('moves a card down into a full row and keeps both row sizes', () => {
    const moved = moveCardBetweenRows(TWELVE_CARDS, 'a', 0, 1, 0, CAPACITY_SIX);
    expect(splitHandIntoRows(moved, CAPACITY_SIX)).toEqual([
      ['b', 'c', 'd', 'e', 'f', 'l'],
      ['a', 'g', 'h', 'i', 'j', 'k'],
    ]);
  });

  it('inserts into a target row with room and still keeps the displayed row sizes', () => {
    const moved = moveCardBetweenRows(EIGHT_CARDS, 'e', 1, 0, 1, CAPACITY_SIX);
    expect(moved).toEqual(['a', 'e', 'b', 'c', 'f', 'g', 'h', 'd']);
    expect(splitHandIntoRows(moved, CAPACITY_SIX)).toEqual([
      ['a', 'e', 'b', 'c'],
      ['f', 'g', 'h', 'd'],
    ]);
  });

  it('places a card dropped past the end of the target row in its last slot', () => {
    const moved = moveCardBetweenRows(TWELVE_CARDS, 'a', 0, 1, 6, CAPACITY_SIX);
    expect(splitHandIntoRows(moved, CAPACITY_SIX)).toEqual([
      ['b', 'c', 'd', 'e', 'f', 'l'],
      ['g', 'h', 'i', 'j', 'k', 'a'],
    ]);
  });

  it('keeps the same cards after a cross-row move', () => {
    const moved = moveCardBetweenRows(TWELVE_CARDS, 'c', 0, 1, 3, CAPACITY_SIX);
    expect([...moved].sort()).toEqual([...TWELVE_CARDS].sort());
  });

  it('leaves the order unchanged when the card is not in the source row', () => {
    expect(moveCardBetweenRows(TWELVE_CARDS, 'g', 0, 1, 0, CAPACITY_SIX)).toEqual(TWELVE_CARDS);
  });
});

describe('rowIndexAtY', () => {
  const spans = [
    { top: 0, bottom: 50 },
    { top: 80, bottom: 130 },
  ];

  it('returns the row whose box contains the point', () => {
    expect(rowIndexAtY(90, spans, 0)).toBe(1);
  });

  it('accepts a point within the padding around a row', () => {
    expect(rowIndexAtY(58, spans, 10)).toBe(0);
  });

  it('returns null for a point outside every row', () => {
    expect(rowIndexAtY(200, spans, 10)).toBeNull();
  });

  it('skips rows that are not rendered', () => {
    expect(rowIndexAtY(90, [null, { top: 80, bottom: 130 }], 0)).toBe(1);
  });
});

describe('insertionIndexAtX', () => {
  const centres = [20, 60, 100];

  it('inserts before every card left of the pointer', () => {
    expect(insertionIndexAtX(70, centres)).toBe(2);
  });

  it('inserts at the start when the pointer is left of every card', () => {
    expect(insertionIndexAtX(5, centres)).toBe(0);
  });

  it('inserts at the end when the pointer is right of every card', () => {
    expect(insertionIndexAtX(500, centres)).toBe(3);
  });
});
