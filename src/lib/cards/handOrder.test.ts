import { describe, expect, it } from 'vitest';
import { addedHandCards, mergeHandOrder, mergeHandOrderWithCopies } from './handOrder';

describe('mergeHandOrder', () => {
  it('keeps the saved order of cards still in hand', () => {
    expect(mergeHandOrder(['KH.0', '2S.0', 'AD.0'], ['AD.0', 'KH.0', '2S.0'])).toEqual([
      'KH.0',
      '2S.0',
      'AD.0',
    ]);
  });

  it('drops cards that left the hand', () => {
    expect(mergeHandOrder(['KH.0', '2S.0', 'AD.0'], ['2S.0', 'AD.0'])).toEqual(['2S.0', 'AD.0']);
  });

  it('appends newly drawn cards at the right end', () => {
    expect(mergeHandOrder(['KH.0', '2S.0'], ['2S.0', '9C.0', 'KH.0'])).toEqual([
      'KH.0',
      '2S.0',
      '9C.0',
    ]);
  });

  it('returns the hand in its own order when nothing is saved', () => {
    expect(mergeHandOrder([], ['9C.0', '3H.1'])).toEqual(['9C.0', '3H.1']);
  });

  it('does not mutate the saved order', () => {
    const saved = ['KH.0', '2S.0'];
    mergeHandOrder(saved, ['2S.0']);
    expect(saved).toEqual(['KH.0', '2S.0']);
  });
});

describe('mergeHandOrderWithCopies', () => {
  it('keeps every copy of a repeated card that is still in hand', () => {
    expect(mergeHandOrderWithCopies(['R5', 'G2', 'R5'], ['R5', 'R5', 'G2'])).toEqual([
      'R5',
      'G2',
      'R5',
    ]);
  });

  it('appends a newly drawn copy of a card already in hand', () => {
    expect(mergeHandOrderWithCopies(['R5', 'G2'], ['G2', 'R5', 'R5'])).toEqual(['R5', 'G2', 'R5']);
  });

  it('drops a copy that was played', () => {
    expect(mergeHandOrderWithCopies(['R5', 'R5', 'G2'], ['R5', 'G2'])).toEqual(['R5', 'G2']);
  });

  it('returns the hand in its own order when nothing is saved', () => {
    expect(mergeHandOrderWithCopies([], ['Y9', 'Y9', 'B1'])).toEqual(['Y9', 'Y9', 'B1']);
  });
});

describe('addedHandCards', () => {
  it('returns the cards present after but not before', () => {
    expect(addedHandCards(['KH.0', '2S.0'], ['KH.0', '2S.0', '7H.0'])).toEqual(['7H.0']);
  });

  it('returns two cards when a penalty adds a pair', () => {
    expect(addedHandCards(['KH.0'], ['KH.0', '4C.0', '8D.1'])).toEqual(['4C.0', '8D.1']);
  });

  it('ignores cards that were removed', () => {
    expect(addedHandCards(['KH.0', '2S.0'], ['2S.0'])).toEqual([]);
  });

  it('counts a duplicate code once per copy in the hand', () => {
    expect(addedHandCards(['7H.0'], ['7H.0', '7H.0'])).toEqual(['7H.0']);
  });
});
