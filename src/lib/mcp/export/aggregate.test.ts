import { describe, it, expect } from 'vitest';
import { aggregateHeaders, aggregateName, aggregateRows } from './aggregate';
import type { CsvRow } from './rows';

const ROWS: CsvRow[] = [
  { player: 'vera', game: 'least-count', score: 5, wrong: true },
  { player: 'fred', game: 'least-count', score: 9, wrong: false },
  { player: 'vera', game: 'uno', score: 7, wrong: false },
  { player: 'fred', game: 'uno', score: '', wrong: '' },
];

describe('aggregateName', () => {
  it('names an aggregate fn_column', () => {
    expect(aggregateName({ column: 'score', fn: 'avg' })).toBe('avg_score');
  });

  it('lists group columns before aggregate columns', () => {
    expect(
      aggregateHeaders(['player'], [
        { column: 'score', fn: 'avg' },
        { column: 'score', fn: 'count' },
      ])
    ).toEqual(['player', 'avg_score', 'count_score']);
  });
});

describe('aggregateRows', () => {
  it('groups in first-seen order and rounds decimals to two places', () => {
    const rows = aggregateRows(ROWS, ['player'], [{ column: 'score', fn: 'avg' }]);

    expect(rows).toEqual([
      { player: 'vera', avg_score: 6 },
      { player: 'fred', avg_score: 9 },
    ]);
  });

  it('counts non-blank values only and skips blanks for numeric functions', () => {
    const [summary] = aggregateRows(ROWS, [], [
      { column: 'score', fn: 'count' },
      { column: 'score', fn: 'sum' },
      { column: 'score', fn: 'min' },
      { column: 'score', fn: 'max' },
    ]);

    expect(summary).toEqual({ count_score: 3, sum_score: 21, min_score: 5, max_score: 9 });
  });

  it('returns one row over every input row when there is no group', () => {
    expect(aggregateRows(ROWS, [], [{ column: 'score', fn: 'sum' }])).toEqual([
      { sum_score: 21 },
    ]);
  });

  it('returns a zero count and blank averages for an empty input', () => {
    expect(
      aggregateRows([], [], [
        { column: 'score', fn: 'count' },
        { column: 'score', fn: 'sum' },
        { column: 'score', fn: 'avg' },
      ])
    ).toEqual([{ count_score: 0, sum_score: 0, avg_score: '' }]);
  });

  it('returns no groups for a grouped aggregate over no rows', () => {
    expect(aggregateRows([], ['player'], [{ column: 'score', fn: 'count' }])).toEqual([]);
  });

  it('groups on several columns at once', () => {
    const rows = aggregateRows(ROWS, ['player', 'game'], [{ column: 'score', fn: 'max' }]);

    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual({ player: 'vera', game: 'least-count', max_score: 5 });
  });
});
