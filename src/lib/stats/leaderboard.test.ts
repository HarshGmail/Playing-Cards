import { describe, it, expect } from 'vitest';
import { ALL_GAMES_KEY } from '@/lib/games/catalog';
import {
  buildLeaderboard,
  rankableStatsFor,
  rankByMetric,
  type LeaderboardSource,
  type RankableStats,
} from './leaderboard';

function stats(userId: string, overrides: Partial<RankableStats>): RankableStats {
  return {
    userId,
    rating: 1200,
    ratingUncertainty: 40,
    matchWinRate: 0,
    matchWins: 0,
    gameWinRate: 0,
    podiums: { first: 0, second: 0, third: 0 },
    gamesWon: 0,
    gamesPlayed: 0,
    matchesPlayed: 0,
    ...overrides,
  };
}

const identity = (name: string) => ({ name, username: name.toLowerCase(), profilePicUrl: null });

const RANKED_MATCHES = 10;
const RANKED_ROUNDS = 40;

describe('rankByMetric', () => {
  const entries = [
    { stats: stats('z', { rating: 1250, matchWins: 1, matchWinRate: 0.5, matchesPlayed: 10 }), identity: identity('Zed') },
    { stats: stats('a', { rating: 1250, matchWins: 1, matchWinRate: 0.5, matchesPlayed: 4 }), identity: identity('Amy') },
    { stats: stats('b', { rating: 1250, matchWins: 3, matchWinRate: 0.2, matchesPlayed: 20 }), identity: identity('Ben') },
    { stats: stats('c', { rating: 1100, matchWinRate: 0.6, matchesPlayed: 5 }), identity: identity('Cat') },
  ];

  it('orders by rating, then match wins, then name, sharing ranks on exact ties', () => {
    const rows = rankByMetric('rating', entries, 'a');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Ben', 1],
      ['Amy', 2],
      ['Zed', 2],
      ['Cat', 4],
    ]);
    expect(rows.find((r) => r.isSelf)?.userId).toBe('a');
  });

  it('orders ranked match win rates, then matches played, and lists players under the match minimum without a rank', () => {
    const rows = rankByMetric('winPct', entries, 'a');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Zed', 1],
      ['Ben', 2],
      ['Cat', null],
      ['Amy', null],
    ]);
  });
});

describe('percentage metric qualification', () => {
  const veteran = { stats: stats('v', { matchesPlayed: 7, matchWins: 1, matchWinRate: 1 / 7, gamesPlayed: 30, gamesWon: 9, gameWinRate: 0.3 }), identity: identity('Vic') };
  const newcomer = { stats: stats('n', { matchesPlayed: 2, matchWins: 2, matchWinRate: 1, gamesPlayed: 6, gamesWon: 6, gameWinRate: 1 }), identity: identity('Nia') };

  it('never ranks a 2-match 2-win player above a 7-match player with a lower win percentage', () => {
    const rows = rankByMetric('winPct', [newcomer, veteran], 'v');
    expect(rows.map((r) => [r.name, r.rank, r.shortfallToRank])).toEqual([
      ['Vic', 1, 0],
      ['Nia', null, 5],
    ]);
  });

  it('ranks by game win rate only among players with the game minimum, listing the rest after them', () => {
    const reliable = { stats: stats('r', { matchesPlayed: RANKED_MATCHES, gamesPlayed: RANKED_ROUNDS, gamesWon: 10, gameWinRate: 0.25 }), identity: identity('Ruth') };
    const hot = { stats: stats('h', { matchesPlayed: 3, gamesPlayed: 12, gamesWon: 12, gameWinRate: 1 }), identity: identity('Hal') };
    const steady = { stats: stats('s', { matchesPlayed: 9, gamesPlayed: 33, gamesWon: 15, gameWinRate: 15 / 33 }), identity: identity('Sam') };
    const rows = rankByMetric('gameWinPct', [hot, reliable, steady], 'r');
    expect(rows.map((r) => [r.name, r.rank, r.shortfallToRank])).toEqual([
      ['Sam', 1, 0],
      ['Ruth', 2, 0],
      ['Hal', null, 18],
    ]);
  });

  it('computes rank numbers over the qualified players only, so an unranked 100% player does not push them down', () => {
    const midfield = { stats: stats('d', { matchesPlayed: 8, matchWins: 3, matchWinRate: 3 / 8 }), identity: identity('Dee') };
    const rows = rankByMetric('winPct', [newcomer, veteran, midfield], 'v');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Dee', 1],
      ['Vic', 2],
      ['Nia', null],
    ]);
  });

  it('does not apply a minimum to count-based metrics', () => {
    const rows = rankByMetric('matchWins', [newcomer, veteran], 'v');
    expect(rows.map((r) => [r.name, r.rank, r.shortfallToRank])).toEqual([
      ['Nia', 1, 0],
      ['Vic', 2, 0],
    ]);
  });
});

describe('rankByMetric win counts', () => {
  const entries = [
    { stats: stats('a', { matchWins: 2, rating: 1300, gamesWon: 10 }), identity: identity('Amy') },
    { stats: stats('b', { matchWins: 2, rating: 1250, gamesWon: 10 }), identity: identity('Ben') },
    { stats: stats('c', { matchWins: 5, rating: 1100, gamesWon: 4 }), identity: identity('Cat') },
  ];

  it('orders by match wins, then rating', () => {
    const rows = rankByMetric('matchWins', entries, 'a');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Cat', 1],
      ['Amy', 2],
      ['Ben', 3],
    ]);
  });

  it('orders by game wins, then match wins, sharing a rank on a full tie', () => {
    const rows = rankByMetric('gamesWon', entries, 'a');
    expect(rows.map((r) => [r.name, r.rank])).toEqual([
      ['Amy', 1],
      ['Ben', 1],
      ['Cat', 3],
    ]);
  });
});

describe('rankByMetric current streaks', () => {
  it('copies current streaks onto rows and defaults missing ones to zero', () => {
    const rows = rankByMetric(
      'rating',
      [
        {
          stats: stats('a', { rating: 1300, streaks: { currentGameStreak: 3, currentMatchStreak: 2 } }),
          identity: identity('Amy'),
        },
        { stats: stats('b', {}), identity: identity('Ben') },
      ],
      'a'
    );
    expect(rows.map((r) => [r.name, r.currentGameStreak, r.currentMatchStreak])).toEqual([
      ['Amy', 3, 2],
      ['Ben', 0, 0],
    ]);
  });
});

describe('rankableStatsFor', () => {
  const source: LeaderboardSource = {
    userId: 'u',
    rating: 1211,
    matchesPlayed: 56,
    matchWins: 19,
    gamesWon: 201,
    gamesPlayed: 628,
    podiums: { first: 19, second: 13, third: 19 },
    ratingsByGame: {
      'least-count': {
        rating: 1211,
        sigma: 3.5,
        ratedMatches: 30,
        record: { matchesPlayed: 36, matchWins: 13, gamesWon: 101, gamesPlayed: 289 },
      },
      'exploding-kittens': { rating: 1180, ratedMatches: 0 },
    },
  };

  it('uses every game combined for the all-included view', () => {
    expect(rankableStatsFor(source, ALL_GAMES_KEY)).toMatchObject({
      matchesPlayed: 56,
      matchWins: 19,
      gamesWon: 201,
      matchWinRate: 19 / 56,
    });
  });

  it('uses the format record and format rating for a single game', () => {
    expect(rankableStatsFor(source, 'least-count')).toMatchObject({
      rating: 1211,
      matchesPlayed: 36,
      matchWins: 13,
      gamesWon: 101,
      gamesPlayed: 289,
      matchWinRate: 13 / 36,
    });
  });

  it('leaves out players with no rated match in that format', () => {
    expect(rankableStatsFor(source, 'exploding-kittens')).toBeNull();
    expect(rankableStatsFor(source, 'never-played')).toBeNull();
  });
});

describe('buildLeaderboard', () => {
  const entries = ['a', 'b', 'c', 'd'].map((id, index) => ({
    stats: stats(id, { matchWins: 10 - index }),
    identity: identity(id.toUpperCase()),
  }));

  it('keeps the top rows and still reports the viewer rank when they fall outside them', () => {
    const { rows, self } = buildLeaderboard('matchWins', entries, 'd', 2);
    expect(rows.map((row) => row.userId)).toEqual(['a', 'b']);
    expect(self).toMatchObject({ userId: 'd', rank: 4 });
  });
});

describe('rating uncertainty', () => {
  const source: LeaderboardSource = {
    userId: 'u',
    rating: 1211,
    sigma: 2,
    matchesPlayed: 56,
    matchWins: 19,
    gamesWon: 201,
    gamesPlayed: 628,
    podiums: { first: 19, second: 13, third: 19 },
    ratingsByGame: {
      'least-count': {
        rating: 1211,
        sigma: 3.5,
        ratedMatches: 30,
        record: { matchesPlayed: 36, matchWins: 13, gamesWon: 101, gamesPlayed: 289 },
      },
    },
  };

  it('carries the display uncertainty of the chosen ladder into the row stats', () => {
    expect(rankableStatsFor(source, 'least-count')).toMatchObject({ ratingUncertainty: 42 });
    expect(rankableStatsFor(source, ALL_GAMES_KEY)).toMatchObject({ ratingUncertainty: 24 });
  });

  it('falls back to the new-player uncertainty when a stored rating predates sigma', () => {
    expect(rankableStatsFor({ ...source, sigma: undefined }, ALL_GAMES_KEY)).toMatchObject({
      ratingUncertainty: 100,
    });
  });
});

