import { describe, it, expect } from 'vitest';
import { recordsAfter, sortCursorOf, sortRecords, type SortPlan } from './sortPage';
import type { ExportRecord } from './records';

function recordOf(
  matchId: string,
  index: number,
  score: string | number | boolean | null
): ExportRecord {
  return {
    position: { matchId, index },
    values: score === null ? {} : { score },
    participantIds: [],
    showerId: null,
    outcome: null,
  };
}

const MATCH_A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const MATCH_B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const DESC: SortPlan = { column: 'score', order: 'desc' };
const ASC: SortPlan = { column: 'score', order: 'asc' };

function scoresOf(records: ExportRecord[]): Array<string | number> {
  return records.map((record) => record.values.score as string | number);
}

describe('sortRecords', () => {
  it('orders numbers ascending or descending', () => {
    const records = [recordOf(MATCH_A, 0, 3), recordOf(MATCH_A, 1, 9), recordOf(MATCH_B, 0, 5)];

    expect(scoresOf(sortRecords(records, ASC))).toEqual([3, 5, 9]);
    expect(scoresOf(sortRecords(records, DESC))).toEqual([9, 5, 3]);
  });

  it('puts blank values last whichever way the order runs', () => {
    const records = [recordOf(MATCH_A, 0, null), recordOf(MATCH_A, 1, 4), recordOf(MATCH_B, 0, 1)];

    expect(scoresOf(sortRecords(records, ASC)).map((value) => value ?? 'blank')).toEqual([
      1, 4, 'blank',
    ]);
    expect(scoresOf(sortRecords(records, DESC)).map((value) => value ?? 'blank')).toEqual([
      4, 1, 'blank',
    ]);
  });

  it('breaks ties by match and then row position, the same in both directions', () => {
    const records = [recordOf(MATCH_B, 0, 2), recordOf(MATCH_A, 1, 2), recordOf(MATCH_A, 0, 2)];

    const ascending = sortRecords(records, ASC).map((record) => record.position);
    const descending = sortRecords(records, DESC).map((record) => record.position);

    expect(ascending).toEqual([
      { matchId: MATCH_A, index: 0 },
      { matchId: MATCH_A, index: 1 },
      { matchId: MATCH_B, index: 0 },
    ]);
    expect(descending).toEqual(ascending);
  });

  it('sorts booleans as 0 and 1', () => {
    const records = [recordOf(MATCH_A, 0, true), recordOf(MATCH_A, 1, false)];

    expect(scoresOf(sortRecords(records, ASC))).toEqual([false, true]);
  });
});

describe('recordsAfter', () => {
  it('returns every record when there is no cursor', () => {
    const sorted = sortRecords([recordOf(MATCH_A, 0, 1), recordOf(MATCH_A, 1, 2)], ASC);

    expect(recordsAfter(sorted, ASC, null)).toEqual(sorted);
  });

  it('resumes strictly after the cursor record, even when a tie straddles the page', () => {
    const records = [
      recordOf(MATCH_A, 0, 5),
      recordOf(MATCH_A, 1, 5),
      recordOf(MATCH_B, 0, 5),
      recordOf(MATCH_B, 1, 7),
    ];
    const sorted = sortRecords(records, DESC);
    const cursor = sortCursorOf(sorted[1], DESC);

    const remaining = recordsAfter(sorted, DESC, cursor);

    expect(sorted[1].position).toEqual({ matchId: MATCH_A, index: 0 });
    expect(remaining.map((record) => record.position)).toEqual([
      { matchId: MATCH_A, index: 1 },
      { matchId: MATCH_B, index: 0 },
    ]);
  });

  it('keeps blank values after the cursor for a blank cursor', () => {
    const records = [recordOf(MATCH_A, 0, 1), recordOf(MATCH_A, 1, null)];
    const sorted = sortRecords(records, ASC);
    const cursor = sortCursorOf(sorted[1], ASC);

    expect(recordsAfter(sorted, ASC, cursor)).toEqual([]);
  });
});
