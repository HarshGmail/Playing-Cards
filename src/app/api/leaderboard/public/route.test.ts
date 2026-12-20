import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PUBLIC_LEADERBOARD_LIMIT } from '@/lib/domain/publicLeaderboard';

interface FakeDoc {
  userId?: string;
  _id?: string;
  [field: string]: unknown;
}

let playerStatsDocs: FakeDoc[] = [];
let userDocs: FakeDoc[] = [];

vi.mock('@/lib/db/collections', () => ({
  getPlayerStats: async () => ({
    find: (filter: { gamesPlayed?: { $gt: number } }) => ({
      toArray: async () =>
        playerStatsDocs.filter((doc) => !filter.gamesPlayed || (doc.gamesPlayed as number) > 0),
    }),
  }),
  getFriendships: async () => ({
    find: () => ({ toArray: async () => [] }),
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
vi.mock('@/lib/logger', () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { GET } = await import('./route');

const LEADER_EMAIL = 'leader@example.test';
const OUTSIDER_EMAIL = 'outsider@example.test';
const PLAYER_COUNT = PUBLIC_LEADERBOARD_LIMIT + 10;

function idFor(index: number): string {
  return index.toString(16).padStart(24, '0');
}

function playerStats(index: number) {
  return {
    userId: idFor(index),
    rating: 1000 + index,
    sigma: 4,
    matchWins: 1,
    matchesPlayed: 2,
    gamesWon: 3,
    gamesPlayed: 5,
    podiums: { first: 1, second: 0, third: 0 },
    ratingsByGame: {
      'least-count': {
        rating: 1000 + index,
        sigma: 4,
        ratedMatches: 2,
        record: { matchesPlayed: 2, matchWins: 1, gamesWon: 3, gamesPlayed: 5 },
      },
    },
  };
}

function userFor(index: number) {
  const isLeader = index === PLAYER_COUNT - 1;
  return {
    _id: idFor(index),
    name: `Player ${index}`,
    username: `player${index}`,
    email: isLeader ? LEADER_EMAIL : OUTSIDER_EMAIL,
    profilePicUrl: null,
  };
}

async function fetchBody() {
  const response = await GET();
  expect(response.status).toBe(200);
  return { response, body: await response.json() };
}

describe('GET /api/leaderboard/public', () => {
  beforeEach(() => {
    playerStatsDocs = Array.from({ length: PLAYER_COUNT }, (_, index) => playerStats(index));
    userDocs = Array.from({ length: PLAYER_COUNT }, (_, index) => userFor(index));
  });

  it('returns no email and no account id in any row', async () => {
    const { body } = await fetchBody();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('@example.test');
    for (const row of body.rows) {
      expect(Object.keys(row).sort()).toEqual(
        ['gamesPlayed', 'name', 'profilePicUrl', 'rank', 'rating', 'ratingUncertainty', 'username'].sort()
      );
    }
  });

  it('caps the rows at the public limit', async () => {
    const { body } = await fetchBody();
    expect(body.rows).toHaveLength(PUBLIC_LEADERBOARD_LIMIT);
  });

  it('ranks everyone globally by rating, highest first, without a viewer', async () => {
    const { body } = await fetchBody();
    expect(body.rows[0]).toMatchObject({ rank: 1, username: `player${PLAYER_COUNT - 1}`, rating: 1000 + PLAYER_COUNT - 1 });
    expect(body.rows.map((row: { rank: number }) => row.rank)).toEqual(
      Array.from({ length: PUBLIC_LEADERBOARD_LIMIT }, (_, index) => index + 1)
    );
  });

  it('sets a short shared cache window on the response', async () => {
    const { response } = await fetchBody();
    expect(response.headers.get('Cache-Control')).toContain('s-maxage=60');
  });
});
