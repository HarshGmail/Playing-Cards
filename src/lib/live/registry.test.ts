import { describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';
import { registeredLiveGameKeys } from './gameKeys';

const { findMatch, FakeMatchServiceError } = vi.hoisted(() => {
  class FakeMatchServiceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  }
  return { findMatch: vi.fn(), FakeMatchServiceError };
});

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findMatch }),
  getOnlineShowdownGames: async () => ({}),
  getLiveGames: async () => ({}),
}));
vi.mock('@/lib/matches/onlineShowdownHistory', () => ({ saveRoundHistory: vi.fn() }));
vi.mock('@/lib/matches/service', () => ({ MatchServiceError: FakeMatchServiceError }));

const { liveStoreFor, liveStoreForMatch } = await import('./registry');

const MATCH_ID = '64b000000000000000000001';

async function codeOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (err) {
    return (err as { code?: string }).code ?? null;
  }
}

describe('server live registry', () => {
  it('has an engine for every registered game key, under that key', () => {
    for (const key of registeredLiveGameKeys()) {
      expect(liveStoreFor(key)?.engine.key).toBe(key);
    }
  });

  it('has no engine for games that are not registered', () => {
    expect(liveStoreFor('exploding-kittens')).toBeNull();
    expect(liveStoreFor(undefined)).toBeNull();
  });

  it('resolves a match to its store from its game', async () => {
    findMatch.mockResolvedValueOnce({
      _id: new ObjectId(MATCH_ID),
      gameType: 'other',
      gameLabel: 'Least Showdown',
    });
    const store = await liveStoreForMatch(MATCH_ID);
    expect(store.engine.key).toBe('least-showdown');
  });

  it('resolves a Least Count match to the Least Count engine', async () => {
    findMatch.mockResolvedValueOnce({ _id: new ObjectId(MATCH_ID), gameType: 'least-count' });
    const store = await liveStoreForMatch(MATCH_ID);
    expect(store.engine.key).toBe('least-count');
  });

  it('refuses a match whose game has no engine', async () => {
    findMatch.mockResolvedValueOnce({
      _id: new ObjectId(MATCH_ID),
      gameType: 'other',
      gameLabel: 'Exploding Kittens',
    });
    expect(await codeOf(() => liveStoreForMatch(MATCH_ID))).toBe('NOT_ONLINE');
  });

  it('reports a missing match as not found', async () => {
    findMatch.mockResolvedValueOnce(null);
    expect(await codeOf(() => liveStoreForMatch(MATCH_ID))).toBe('NOT_FOUND');
    expect(await codeOf(() => liveStoreForMatch('not-an-id'))).toBe('NOT_FOUND');
  });
});
