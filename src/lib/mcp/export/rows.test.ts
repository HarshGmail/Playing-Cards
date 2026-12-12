import { describe, it, expect } from 'vitest';
import { ALL_MILESTONES } from '@/lib/domain/milestones';
import { displayUncertainty, START_RATING } from '@/lib/domain/rating';
import { milestoneRows, playerStatsRows, viewerRoleOf } from './rows';

const NOW = new Date('2026-04-10T12:00:00Z');

const baseMatch = {
  creatorId: 'creator',
  roster: [
    {
      userId: 'player',
      userName: 'P',
      joinedAtRound: 1,
      status: 'active' as const,
      dnfAfterRound: null,
      order: 0,
    },
  ],
  spectators: [{ userId: 'watcher', userName: 'W' }],
};

function gameRating(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Least Count',
    rating: 1210,
    peakRating: 1230,
    ratedMatches: 4,
    record: { matchesPlayed: 4, matchWins: 2, gamesWon: 3, gamesPlayed: 8 },
    ...overrides,
  };
}

function statsDoc(ratingsByGame: Record<string, unknown>) {
  return {
    rating: 1210,
    peakRating: 1230,
    ratedMatches: 4,
    matchesPlayed: 4,
    matchWins: 2,
    gamesWon: 3,
    gamesPlayed: 8,
    winPct: 3 / 8,
    averageRank: 1.5,
    podiums: { first: 2, second: 1, third: 0 },
    ratingsByGame,
    streaks: {
      longestGameStreak: 2,
      currentGameStreak: 1,
      gameStreakCounts: { 3: 0, 4: 0, 5: 0, 6: 0 },
      longestMatchStreak: 1,
      currentMatchStreak: 0,
      longestDayStreak: 1,
      currentDayStreak: 0,
      lastActiveDay: null,
    },
    milestones: [{ id: ALL_MILESTONES[0].id, achievedAt: new Date('2026-04-01T00:00:00Z') }],
  } as unknown as Parameters<typeof playerStatsRows>[0];
}

describe('viewerRoleOf', () => {
  it('names the role the viewer has in the match, and falls back to viewer', () => {
    expect(viewerRoleOf(baseMatch, 'creator')).toBe('creator');
    expect(viewerRoleOf(baseMatch, 'player')).toBe('player');
    expect(viewerRoleOf(baseMatch, 'watcher')).toBe('spectator');
    expect(viewerRoleOf(baseMatch, 'friend-of-player')).toBe('viewer');
  });
});

describe('playerStatsRows', () => {
  it('writes an overall row and one row per game when every game is wanted', () => {
    const rows = playerStatsRows(statsDoc({ 'least-count': gameRating() }), 'all', NOW);

    expect(rows.map((row) => row.game)).toEqual(['all', 'least-count']);
    expect(rows[0].milestones_unlocked).toBe(1);
    expect(rows[1].win_pct).toBe(0.38);
  });

  it('reports rating uncertainty and rated rounds for the overall and per-game rows', () => {
    const doc = {
      ...statsDoc({ 'least-count': gameRating({ sigma: 2.5, ratedRounds: 12 }) }),
      sigma: 3.5,
      ratedRounds: 20,
    } as unknown as Parameters<typeof playerStatsRows>[0];
    const [overall, perGame] = playerStatsRows(doc, 'all', NOW);

    expect(overall).toMatchObject({ rating_uncertainty: 42, rated_rounds: 20 });
    expect(perGame).toMatchObject({ rating_uncertainty: 30, rated_rounds: 12 });
  });

  it('defaults uncertainty to the app default and rated rounds to zero when missing', () => {
    const rows = playerStatsRows(statsDoc({ 'least-count': gameRating() }), 'all', NOW);

    expect(rows[0]).toMatchObject({ rated_rounds: 0 });
    expect(rows[0].rating_uncertainty).toBe(displayUncertainty());
    expect(rows[1]).toMatchObject({ rated_rounds: 0 });
  });

  it('keeps only the named game and drops the overall row', () => {
    const rows = playerStatsRows(
      statsDoc({ 'least-count': gameRating(), uno: gameRating({ name: 'UNO' }) }),
      'uno',
      NOW
    );

    expect(rows.map((row) => row.game)).toEqual(['uno']);
  });

  it('gives zeroes and no rows for a player with no stats document', () => {
    const rows = playerStatsRows(null, 'all', NOW);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      game: 'all',
      rating: START_RATING,
      matches: 0,
      milestones_unlocked: 0,
      rated_rounds: 0,
    });
  });
});

describe('milestoneRows', () => {
  it('drops an achievement whose id is no longer in the catalogue', () => {
    const rows = milestoneRows([
      { id: ALL_MILESTONES[0].id, achievedAt: new Date('2026-04-01T00:00:00Z') },
      { id: 'retired-milestone', achievedAt: new Date('2026-04-02T00:00:00Z') },
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      milestone_id: ALL_MILESTONES[0].id,
      achieved_at: '2026-04-01T00:00:00.000Z',
    });
  });
});
