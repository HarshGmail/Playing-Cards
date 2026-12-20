import { describe, it, expect, vi, beforeEach } from 'vitest';

interface FakeDocs {
  users: number;
  scoredRows: Array<{ _id: string; rounds: number }>;
  matchRows: Array<Record<string, unknown>>;
}

let fakeDocs: FakeDocs = { users: 0, scoredRows: [], matchRows: [] };

vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock('@/lib/db/collections', () => ({
  getUsers: async () => ({
    countDocuments: async () => fakeDocs.users,
  }),
  getScores: async () => ({
    aggregate: () => ({ toArray: async () => fakeDocs.scoredRows }),
  }),
  getMatches: async () => ({
    aggregate: () => ({ toArray: async () => fakeDocs.matchRows }),
  }),
}));
vi.mock('@/lib/logger', () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { GET } = await import('./route');

const ALLOWED_TOP_KEYS = ['formats', 'otherFormatsCount', 'totals'];
const ALLOWED_TOTAL_KEYS = ['liveGamesPlayed', 'matchesPlayed', 'players', 'roundsPlayed'];
const ALLOWED_FORMAT_KEYS = ['key', 'label', 'matches', 'players', 'rounds'];
const PERSONAL_MARKERS = ['@example.test', 'private-name', 'user-secret-id', 'Private Player'];

function keysOf(value: unknown): string[] {
  return value && typeof value === 'object' ? Object.keys(value) : [];
}

function fakeDataWithPersonalFields(): FakeDocs {
  return {
    users: 42,
    scoredRows: [
      { _id: 'match-a', rounds: 3 },
      { _id: 'match-b', rounds: 5 },
    ],
    matchRows: [
      {
        matchId: 'match-a',
        gameType: 'least-count',
        playMode: 'online',
        playerIds: ['user-secret-id', 'other-user'],
        name: 'Private Player vs friends',
        creatorEmail: 'private-name@example.test',
      },
      {
        matchId: 'match-b',
        gameType: 'other',
        gameLabel: 'UNO',
        playMode: 'track',
        playerIds: ['user-secret-id'],
        name: 'Private Player again',
      },
    ],
  };
}

describe('GET /api/stats/public', () => {
  beforeEach(() => {
    fakeDocs = fakeDataWithPersonalFields();
  });

  it('returns the aggregate totals and format rows', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.totals).toEqual({ players: 42, matchesPlayed: 2, roundsPlayed: 8, liveGamesPlayed: 1 });
    expect(body.formats.map((format: { key: string }) => format.key)).toEqual(['uno', 'least-count']);
    expect(body.otherFormatsCount).toBe(0);
  });

  it('exposes only aggregate keys and no personal details', async () => {
    const body = await (await GET()).json();
    expect(Object.keys(body).sort()).toEqual(ALLOWED_TOP_KEYS);
    expect(Object.keys(body.totals).sort()).toEqual(ALLOWED_TOTAL_KEYS);
    for (const format of body.formats) {
      expect(Object.keys(format).sort()).toEqual(ALLOWED_FORMAT_KEYS);
    }
    const serialized = JSON.stringify(body);
    for (const marker of PERSONAL_MARKERS) {
      expect(serialized).not.toContain(marker);
    }
  });

  it('sets a shared cache window on the response', async () => {
    const response = await GET();
    expect(response.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=900');
  });
});
