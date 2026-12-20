import { describe, it, expect } from 'vitest';
import type { LeaderboardRow } from '@/types';
import {
  LANDING_LEADERBOARD_VISIBLE_ROWS,
  landingVisibleLeaderboardRows,
  publicRankedRows,
} from './publicLeaderboard';
import type { PublicLeaderboardRow } from './publicLeaderboard';

function rowFor(overrides: Partial<LeaderboardRow>): LeaderboardRow {
  return {
    rank: 1,
    shortfallToRank: 0,
    userId: '665f1c2b9d1e4a0012345601',
    name: 'Asha',
    username: 'asha',
    profilePicUrl: null,
    rating: 1234.6,
    ratingUncertainty: 5,
    matchWinRate: 0.5,
    matchWins: 2,
    gameWinRate: 0.4,
    podiums: { first: 2, second: 0, third: 0 },
    gamesWon: 4,
    gamesPlayed: 10,
    matchesPlayed: 4,
    currentGameStreak: 0,
    currentMatchStreak: 0,
    isSelf: false,
    ...overrides,
  };
}

describe('publicRankedRows', () => {
  it('keeps only the public fields and never the account id or private stats', () => {
    const [row] = publicRankedRows([rowFor({})]);
    expect(Object.keys(row).sort()).toEqual(
      ['gamesPlayed', 'name', 'profilePicUrl', 'rank', 'rating', 'ratingUncertainty', 'username'].sort()
    );
    expect(row).toEqual({
      rank: 1,
      name: 'Asha',
      username: 'asha',
      profilePicUrl: null,
      rating: 1234.6,
      ratingUncertainty: 5,
      gamesPlayed: 10,
    });
  });

  it('drops players who are not yet ranked', () => {
    const rows = publicRankedRows([
      rowFor({ rank: 1, name: 'Ranked' }),
      rowFor({ rank: null, name: 'Unranked', shortfallToRank: 3 }),
    ]);
    expect(rows.map((row) => row.name)).toEqual(['Ranked']);
  });
});

describe('landingVisibleLeaderboardRows', () => {
  function rowsCount(count: number): PublicLeaderboardRow[] {
    return Array.from({ length: count }, (_, index) => ({
      rank: index + 1,
      name: `Player ${index + 1}`,
      username: `player${index + 1}`,
      profilePicUrl: null,
      rating: 1000 - index,
      ratingUncertainty: 5,
      gamesPlayed: 10,
    }));
  }

  it('shows at most the landing row limit', () => {
    const visible = landingVisibleLeaderboardRows(rowsCount(50));
    expect(visible).toHaveLength(LANDING_LEADERBOARD_VISIBLE_ROWS);
    expect(visible.map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('keeps every row when the list is shorter than the limit', () => {
    expect(landingVisibleLeaderboardRows(rowsCount(3)).map((row) => row.rank)).toEqual([1, 2, 3]);
  });

  it('returns an empty list when there are no rows', () => {
    expect(landingVisibleLeaderboardRows([])).toEqual([]);
  });

  it('keeps the limit at ten rows', () => {
    expect(LANDING_LEADERBOARD_VISIBLE_ROWS).toBe(10);
  });
});
