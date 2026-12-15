import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { ObjectId } from 'mongodb';

interface StoredMatch {
  _id: ObjectId;
  creatorId: string;
  status: 'active' | 'ended';
  gameType: 'least-count' | 'other';
  gameLabel: string | null;
  playMode?: 'track' | 'online';
  deckCount?: number;
  deletedAt: null;
  version: number;
  roster: unknown[];
  roundsPlayed: number;
}

const CREATOR_ID = new ObjectId().toString();
const OTHER_ID = new ObjectId().toString();
const MATCH_ID = new ObjectId();

let storedMatch: StoredMatch;
let storedLiveDoc: { table: unknown; roundRecorded: boolean } | null;
const updateOne = vi.fn();

vi.mock('@/lib/auth/jwt', () => ({ verifyJwt: async () => null }));
vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({
    findOne: async () => storedMatch,
    updateOne: (...args: unknown[]) => updateOne(...args),
  }),
  getLiveGames: vi.fn(),
  getOnlineShowdownGames: vi.fn(),
  getUsers: vi.fn(),
}));
vi.mock('@/lib/live/service', () => ({
  loadDoc: async () => storedLiveDoc,
}));
vi.mock('@/lib/matches/service', () => {
  class MatchServiceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  }
  return { MatchServiceError };
});
vi.mock('@/lib/logger', () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { POST } = await import('./route');

function matchFixture(overrides: Partial<StoredMatch> = {}): StoredMatch {
  return {
    _id: MATCH_ID,
    creatorId: CREATOR_ID,
    status: 'active',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'track',
    deletedAt: null,
    version: 3,
    roster: [],
    roundsPlayed: 2,
    ...overrides,
  };
}

function setPlayModeAs(userId: string | null, body: Record<string, unknown>) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (userId) headers['x-user-id'] = userId;
  const request = new NextRequest(`https://app.test/api/matches/${MATCH_ID}/play-mode`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return POST(request, { params: { id: MATCH_ID.toString() } });
}

describe('POST /api/matches/[id]/play-mode', () => {
  beforeEach(() => {
    storedMatch = matchFixture();
    storedLiveDoc = null;
    updateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
  });

  it('lets the creator switch a Least Showdown match to online', async () => {
    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'online' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ matchId: MATCH_ID.toString(), playMode: 'online', version: 4 });
    expect(updateOne).toHaveBeenCalledWith(
      { _id: MATCH_ID },
      { $set: { playMode: 'online', deckCount: 1 }, $inc: { version: 1 } }
    );
  });

  it('lets the creator switch an online match to score only when no round is live', async () => {
    storedMatch = matchFixture({ playMode: 'online', deckCount: 2 });
    storedLiveDoc = { table: { phase: 'revealed' }, roundRecorded: true };

    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'track' });

    expect(response.status).toBe(200);
    expect(updateOne).toHaveBeenCalledWith(
      { _id: MATCH_ID },
      { $set: { playMode: 'track' }, $inc: { version: 1 } }
    );
  });

  it('refuses anyone but the creator', async () => {
    const response = await setPlayModeAs(OTHER_ID, { playMode: 'online' });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe('FORBIDDEN');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('refuses a match that has ended', async () => {
    storedMatch = matchFixture({ status: 'ended' });

    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'online' });
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.code).toBe('MATCH_ENDED');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('refuses going to score only while a live round is in progress', async () => {
    storedMatch = matchFixture({ playMode: 'online' });
    storedLiveDoc = { table: { phase: 'playing' }, roundRecorded: false };

    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'track' });
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.code).toBe('ROUND_IN_PROGRESS');
    expect(body.error).toBe('Cancel the live round in progress before switching to score only.');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('refuses going online for a game that does not support it', async () => {
    storedMatch = matchFixture({ gameLabel: 'Rummy' });

    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'online' });
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.code).toBe('GAME_NOT_ONLINE');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('answers 401 when nobody is signed in', async () => {
    const response = await setPlayModeAs(null, { playMode: 'online' });

    expect(response.status).toBe(401);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('rejects a play mode that is neither track nor online', async () => {
    const response = await setPlayModeAs(CREATOR_ID, { playMode: 'hybrid' });

    expect(response.status).toBe(400);
    expect(updateOne).not.toHaveBeenCalled();
  });
});
