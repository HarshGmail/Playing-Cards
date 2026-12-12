import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { ALL_GAMES_KEY } from '@/lib/games/catalog';

interface FakeDoc {
  userId?: string;
  _id?: string;
  [field: string]: unknown;
}

let playerStatsDocs: FakeDoc[] = [];
let friendshipDocs: Array<{ userA: string; userB: string }> = [];
let userDocs: FakeDoc[] = [];

vi.mock('@/lib/db/collections', () => ({
  getPlayerStats: async () => ({
    find: (filter: { userId?: { $in: string[] } }) => ({
      toArray: async () =>
        playerStatsDocs.filter((doc) => !filter.userId || filter.userId.$in.includes(doc.userId!)),
    }),
  }),
  getFriendships: async () => ({
    find: () => ({ toArray: async () => friendshipDocs }),
  }),
  getUsers: async () => ({
    find: (filter: { _id: { $in: { toString(): string }[] } }) => ({
      toArray: async () =>
        userDocs.filter((doc) => filter._id.$in.some((id) => id.toString() === doc._id)),
    }),
  }),
  getMatches: async () => ({
    aggregate: () => ({ toArray: async () => [] }),
  }),
}));
vi.mock('@/lib/auth/jwt', () => ({ verifyJwt: async () => null }));
vi.mock('@/lib/logger', () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { GET } = await import('./route');

const VIEWER = '665f1c2b9d1e4a0012345601';
const NEWCOMER = '665f1c2b9d1e4a0012345602';
const VETERAN = '665f1c2b9d1e4a0012345603';
const GRINDER = '665f1c2b9d1e4a0012345604';

function playerStats(userId: string, totals: { matchesPlayed: number; matchWins: number; gamesPlayed: number; gamesWon: number; rating: number }) {
  return {
    userId,
    sigma: 4,
    podiums: { first: totals.matchWins, second: 0, third: 0 },
    ...totals,
  };
}

const PLAYERS = [
  playerStats(VIEWER, { matchesPlayed: 9, matchWins: 4, gamesPlayed: 20, gamesWon: 5, rating: 1250 }),
  playerStats(NEWCOMER, { matchesPlayed: 2, matchWins: 2, gamesPlayed: 6, gamesWon: 6, rating: 1100 }),
  playerStats(VETERAN, { matchesPlayed: 7, matchWins: 3, gamesPlayed: 40, gamesWon: 12, rating: 1200 }),
  playerStats(GRINDER, { matchesPlayed: 12, matchWins: 2, gamesPlayed: 60, gamesWon: 30, rating: 1300 }),
];

const USERS = [VIEWER, NEWCOMER, VETERAN, GRINDER].map((id) => ({
  _id: id,
  name: `Player ${id.slice(-2)}`,
  username: `player${id.slice(-2)}`,
  profilePicUrl: null,
}));

function leaderboardRequest(query: string): NextRequest {
  return new NextRequest(`https://app.test/api/leaderboard?${query}`, {
    headers: { 'x-user-id': VIEWER },
  });
}

async function fetchRows(query: string) {
  const response = await GET(leaderboardRequest(query));
  expect(response.status).toBe(200);
  const body = await response.json();
  return body.rows as Array<{ userId: string; rank: number | null; shortfallToRank: number; gameWinRate: number }>;
}

describe('GET /api/leaderboard percentage minimums', () => {
  beforeEach(() => {
    playerStatsDocs = PLAYERS;
    userDocs = USERS;
    friendshipDocs = [
      { userA: VIEWER, userB: VETERAN },
      { userA: NEWCOMER, userB: VIEWER },
    ];
  });

  it('ranks only players with the match minimum on match win %, listing the rest unranked after them', async () => {
    const rows = await fetchRows(`scope=global&metric=winPct&game=${ALL_GAMES_KEY}`);
    expect(rows.map((row) => [row.userId, row.rank, row.shortfallToRank])).toEqual([
      [VIEWER, 1, 0],
      [VETERAN, 2, 0],
      [GRINDER, 3, 0],
      [NEWCOMER, null, 5],
    ]);
  });

  it('does not rank a 2-match 2-win player above a 7-match player with a lower win percentage', async () => {
    const rows = await fetchRows(`scope=global&metric=winPct&game=${ALL_GAMES_KEY}`);
    const newcomerIndex = rows.findIndex((row) => row.userId === NEWCOMER);
    const veteranIndex = rows.findIndex((row) => row.userId === VETERAN);
    expect(rows[newcomerIndex].rank).toBeNull();
    expect(veteranIndex).toBeLessThan(newcomerIndex);
  });

  it('applies the same match minimum in the friends scope', async () => {
    const rows = await fetchRows(`scope=friends&metric=winPct&game=${ALL_GAMES_KEY}`);
    expect(rows.map((row) => [row.userId, row.rank])).toEqual([
      [VIEWER, 1],
      [VETERAN, 2],
      [NEWCOMER, null],
    ]);
  });

  it('ranks only players with the round minimum on the new game win % metric', async () => {
    const rows = await fetchRows(`scope=global&metric=gameWinPct&game=${ALL_GAMES_KEY}`);
    expect(rows.map((row) => [row.userId, row.rank, row.shortfallToRank])).toEqual([
      [GRINDER, 1, 0],
      [VETERAN, 2, 0],
      [NEWCOMER, null, 24],
      [VIEWER, null, 10],
    ]);
  });

  it('returns the game win rate for the new metric', async () => {
    const rows = await fetchRows(`scope=global&metric=gameWinPct&game=${ALL_GAMES_KEY}`);
    expect(rows.find((row) => row.userId === GRINDER)?.gameWinRate).toBe(0.5);
  });

  it('does not apply a minimum to match wins, so a 2-match player is still ranked', async () => {
    const rows = await fetchRows(`scope=global&metric=matchWins&game=${ALL_GAMES_KEY}`);
    expect(rows.find((row) => row.userId === NEWCOMER)).toMatchObject({ rank: 4, shortfallToRank: 0 });
  });

  it('rejects an unknown metric', async () => {
    const response = await GET(leaderboardRequest(`scope=global&metric=bogus&game=${ALL_GAMES_KEY}`));
    expect(response.status).toBe(400);
  });
});
