import { describe, it, expect } from 'vitest';
import {
  buildPublicStats,
  PUBLIC_STATS_FORMAT_LIMIT,
  type PublicMatchSummary,
  type PublicStatsInput,
} from './publicStats';

function matchFor(
  index: number,
  overrides: Partial<PublicMatchSummary> = {}
): PublicMatchSummary {
  return {
    matchId: `match-${index}`,
    gameType: 'least-count',
    gameLabel: null,
    playMode: 'track',
    playerIds: ['p1', 'p2'],
    ...overrides,
  };
}

function roundsFor(matches: PublicMatchSummary[], rounds = 3) {
  return matches.map((match) => ({ matchId: match.matchId, rounds }));
}

function inputFor(matches: PublicMatchSummary[], extra: Partial<PublicStatsInput> = {}): PublicStatsInput {
  return { playerCount: 10, matches, roundsByMatch: roundsFor(matches), ...extra };
}

describe('buildPublicStats', () => {
  it('returns zero totals and no formats for empty input', () => {
    expect(buildPublicStats({ playerCount: 0, matches: [], roundsByMatch: [] })).toEqual({
      totals: { players: 0, matchesPlayed: 0, roundsPlayed: 0, liveGamesPlayed: 0 },
      formats: [],
      otherFormatsCount: 0,
    });
  });

  it('counts only matches that have at least one scored round', () => {
    const matches = [matchFor(1), matchFor(2)];
    const stats = buildPublicStats({
      playerCount: 4,
      matches,
      roundsByMatch: [
        { matchId: 'match-1', rounds: 5 },
        { matchId: 'match-2', rounds: 0 },
      ],
    });
    expect(stats.totals).toEqual({ players: 4, matchesPlayed: 1, roundsPlayed: 5, liveGamesPlayed: 0 });
    expect(stats.formats).toEqual([{ key: 'least-count', label: 'Least Count', matches: 1, rounds: 5, players: 2 }]);
  });

  it('ignores matches with no round entry at all', () => {
    const stats = buildPublicStats(inputFor([matchFor(1)], { roundsByMatch: [] }));
    expect(stats.totals.matchesPlayed).toBe(0);
    expect(stats.formats).toEqual([]);
  });

  it('counts live games as scored matches with playMode online', () => {
    const matches = [matchFor(1, { playMode: 'online' }), matchFor(2), matchFor(3, { playMode: 'online' })];
    expect(buildPublicStats(inputFor(matches)).totals.liveGamesPlayed).toBe(2);
  });

  it('sums rounds across scored matches for the totals', () => {
    const matches = [matchFor(1), matchFor(2)];
    const stats = buildPublicStats({
      playerCount: 2,
      matches,
      roundsByMatch: [
        { matchId: 'match-1', rounds: 4 },
        { matchId: 'match-2', rounds: 6 },
      ],
    });
    expect(stats.totals.roundsPlayed).toBe(10);
  });

  it('counts distinct players per format across its matches', () => {
    const matches = [
      matchFor(1, { playerIds: ['p1', 'p2'] }),
      matchFor(2, { playerIds: ['p2', 'p3'] }),
    ];
    const [row] = buildPublicStats(inputFor(matches)).formats;
    expect(row).toMatchObject({ matches: 2, rounds: 6, players: 3 });
  });

  it('labels named variants from the catalog and free-text formats from their label', () => {
    const matches = [
      matchFor(1, { gameType: 'other', gameLabel: 'UNO' }),
      matchFor(2, { gameType: 'other', gameLabel: 'Pinochle Night' }),
    ];
    const labels = buildPublicStats(inputFor(matches)).formats.map((format) => [format.key, format.label]);
    expect(labels).toEqual(
      expect.arrayContaining([
        ['uno', 'UNO'],
        ['pinochle-night', 'Pinochle Night'],
      ])
    );
  });

  it('sorts formats by matches, then rounds, then label', () => {
    const matches = [
      matchFor(1, { gameType: 'other', gameLabel: 'Zebra' }),
      matchFor(2, { gameType: 'other', gameLabel: 'Alpha' }),
      matchFor(3, { gameType: 'other', gameLabel: 'Alpha' }),
      matchFor(4),
      matchFor(5),
    ];
    const stats = buildPublicStats({
      playerCount: 0,
      matches,
      roundsByMatch: [
        { matchId: 'match-1', rounds: 9 },
        { matchId: 'match-2', rounds: 1 },
        { matchId: 'match-3', rounds: 1 },
        { matchId: 'match-4', rounds: 2 },
        { matchId: 'match-5', rounds: 2 },
      ],
    });
    expect(stats.formats.map((format) => format.label)).toEqual(['Least Count', 'Alpha', 'Zebra']);
  });

  it('keeps the top six formats and counts the rest as other formats', () => {
    const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const matches = labels.map((label, index) =>
      matchFor(index, { gameType: 'other', gameLabel: label })
    );
    const stats = buildPublicStats(inputFor(matches));
    expect(stats.formats).toHaveLength(PUBLIC_STATS_FORMAT_LIMIT);
    expect(stats.otherFormatsCount).toBe(labels.length - PUBLIC_STATS_FORMAT_LIMIT);
  });

  it('reports no other formats when six or fewer have matches', () => {
    const matches = [matchFor(1), matchFor(2, { gameType: 'other', gameLabel: 'UNO' })];
    expect(buildPublicStats(inputFor(matches)).otherFormatsCount).toBe(0);
  });
});
