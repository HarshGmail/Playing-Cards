import { describe, it, expect, vi, beforeEach } from 'vitest';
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
}

const CREATOR_ID = 'creator-id';
const OTHER_ID = 'other-id';
const MATCH_ID = new ObjectId();

let storedMatch: StoredMatch;
let storedLiveDoc: { table: unknown; roundRecorded: boolean } | null;
const updateOne = vi.fn();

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

const { playModeMcpTools } = await import('./playMode');

const CONTEXT_AS_CREATOR = { userId: CREATOR_ID, origin: 'https://app.test' };
const CONTEXT_AS_OTHER = { userId: OTHER_ID, origin: 'https://app.test' };

function matchFixture(overrides: Partial<StoredMatch> = {}): StoredMatch {
  return {
    _id: MATCH_ID,
    creatorId: CREATOR_ID,
    status: 'active',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'track',
    deletedAt: null,
    version: 7,
    ...overrides,
  };
}

function setPlayMode(context: typeof CONTEXT_AS_CREATOR, playMode: 'online' | 'track') {
  return playModeMcpTools.set_play_mode.handler(context, {
    match_id: MATCH_ID.toString(),
    play_mode: playMode,
  });
}

describe('set_play_mode', () => {
  beforeEach(() => {
    storedMatch = matchFixture();
    storedLiveDoc = null;
    updateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
  });

  it('lets the creator switch to online and reports the new mode', async () => {
    const result = await setPlayMode(CONTEXT_AS_CREATOR, 'online');

    expect(result).toEqual({ match_id: MATCH_ID.toString(), play_mode: 'online', version: 8 });
    expect(updateOne).toHaveBeenCalledWith(
      { _id: MATCH_ID },
      { $set: { playMode: 'online', deckCount: 1 }, $inc: { version: 1 } }
    );
  });

  it('lets the creator switch to score only when no live round is in progress', async () => {
    storedMatch = matchFixture({ playMode: 'online', deckCount: 2 });
    storedLiveDoc = { table: { phase: 'revealed' }, roundRecorded: true };

    const result = await setPlayMode(CONTEXT_AS_CREATOR, 'track');

    expect(result).toMatchObject({ play_mode: 'track' });
    expect(updateOne).toHaveBeenCalledWith(
      { _id: MATCH_ID },
      { $set: { playMode: 'track' }, $inc: { version: 1 } }
    );
  });

  it('refuses a player who did not create the match', async () => {
    const call = setPlayMode(CONTEXT_AS_OTHER, 'online');

    await expect(call).rejects.toThrow('Forbidden');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('refuses to switch to score only while a live round is in progress', async () => {
    storedMatch = matchFixture({ playMode: 'online' });
    storedLiveDoc = { table: { phase: 'playing' }, roundRecorded: false };

    const call = setPlayMode(CONTEXT_AS_CREATOR, 'track');

    await expect(call).rejects.toThrow('Cancel the live round in progress before switching to score only.');
    expect(updateOne).not.toHaveBeenCalled();
  });
});
