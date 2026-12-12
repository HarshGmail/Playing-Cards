import { describe, expect, it } from 'vitest';
import { replaceHandRow, splitHandIntoRows } from './handRows';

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
