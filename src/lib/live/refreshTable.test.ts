import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const { findOne, bumpLiveGameVersion, fakeStore } = vi.hoisted(() => ({
  findOne: vi.fn(),
  bumpLiveGameVersion: vi.fn(async () => undefined),
  fakeStore: { engine: { key: 'least-showdown' }, collection: async () => ({}) },
}));

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne }),
}));
vi.mock('./registry', () => ({
  liveStoreFor: (key: string | null | undefined) => (key === 'least-showdown' ? fakeStore : null),
}));
vi.mock('./service', () => ({
  bumpLiveGameVersion: (...args: unknown[]) => bumpLiveGameVersion(...(args as [])),
}));

const { refreshLiveTableVersion } = await import('./refreshTable');

const MATCH_ID = new ObjectId().toString();

function onlineShowdownMatch(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(MATCH_ID),
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    deckCount: 1,
    deletedAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  findOne.mockResolvedValue(onlineShowdownMatch());
});

describe('refreshLiveTableVersion', () => {
  it('moves the live table version of an online match, so the setting shows on the next poll', async () => {
    await refreshLiveTableVersion(MATCH_ID);

    expect(bumpLiveGameVersion).toHaveBeenCalledWith(fakeStore, MATCH_ID);
  });

  it('leaves a match that is not played online alone', async () => {
    findOne.mockResolvedValue(onlineShowdownMatch({ playMode: 'track' }));

    await refreshLiveTableVersion(MATCH_ID);

    expect(bumpLiveGameVersion).not.toHaveBeenCalled();
  });

  it('leaves a match with no live game alone', async () => {
    findOne.mockResolvedValue(onlineShowdownMatch({ gameLabel: 'Snap' }));

    await refreshLiveTableVersion(MATCH_ID);

    expect(bumpLiveGameVersion).not.toHaveBeenCalled();
  });

  it('does nothing for a missing or malformed match id', async () => {
    findOne.mockResolvedValue(null);
    await refreshLiveTableVersion(MATCH_ID);
    await refreshLiveTableVersion('not-an-id');

    expect(bumpLiveGameVersion).not.toHaveBeenCalled();
  });
});
