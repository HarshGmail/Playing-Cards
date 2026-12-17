import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId, type Collection } from 'mongodb';
import type { LiveGameDoc } from '@/lib/db/collections';
import { leastShowdownEngine } from './leastShowdown/engine';
import { bumpLiveGameVersion, playLiveMove, pollLiveGame, type LiveGameStore } from './service';

const { findMatch, canWatch, FakeMatchServiceError } = vi.hoisted(() => {
  class FakeMatchServiceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  }
  return {
    findMatch: vi.fn(),
    canWatch: { value: true },
    FakeMatchServiceError,
  };
});

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findMatch }),
}));
vi.mock('@/lib/matches/service', () => ({
  MatchServiceError: FakeMatchServiceError,
  persistRoundScores: vi.fn(),
  completeRoundRecording: vi.fn(),
}));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: async () => canWatch.value,
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const MATCH_ID = '64b000000000000000000002';
const HOST = 'a'.repeat(24);
const GUEST = 'b'.repeat(24);
const SPECTATOR = 'c'.repeat(24);
const OUTSIDER = 'd'.repeat(24);
const STORED_VERSION = 3;

let stored: LiveGameDoc | null = null;

const games = {
  findOne: vi.fn(async (filter: { version?: { $ne: number } }) => {
    if (filter.version === undefined) return stored;
    return stored && stored.version !== filter.version.$ne ? stored : null;
  }),
  findOneAndReplace: vi.fn(async (filter: { version: number }, replacement: LiveGameDoc) => {
    if (stored?.version !== filter.version) return null;
    stored = replacement;
    return replacement;
  }),
  updateOne: vi.fn(async () => {
    if (stored) stored = { ...stored, version: stored.version + 1 };
  }),
};

const store: LiveGameStore = {
  engine: leastShowdownEngine,
  collection: async () => games as unknown as Collection<LiveGameDoc>,
};

function rosterEntry(userId: string, order: number) {
  return { userId, userName: userId.slice(0, 4), joinedAtRound: 1, status: 'active', dnfAfterRound: null, order };
}

function matchDoc(spectatorIds: string[] = [SPECTATOR], spectatorsSeeHands?: boolean) {
  return {
    _id: new ObjectId(MATCH_ID),
    creatorId: HOST,
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    deckCount: 1,
    roster: [rosterEntry(HOST, 0), rosterEntry(GUEST, 1)],
    spectators: spectatorIds.map((userId) => ({ userId, userName: userId.slice(0, 4) })),
    ...(spectatorsSeeHands === undefined ? {} : { spectatorsSeeHands }),
    roundsPlayed: 0,
    status: 'active',
    deletedAt: null,
  };
}

function seatedTable() {
  return leastShowdownEngine.startRound({
    round: 1,
    dealNumber: 1,
    decks: 1,
    seats: [HOST, GUEST],
    randomBelow: () => 0,
  });
}

function seatedHandsOf(playerId: string): string[] {
  return (stored?.table as { hands: Record<string, string[]> }).hands[playerId];
}

async function errorCodeOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (err) {
    return (err as { code?: string }).code ?? null;
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  canWatch.value = true;
  findMatch.mockResolvedValue(matchDoc([SPECTATOR], true));
  stored = {
    _id: MATCH_ID,
    matchId: MATCH_ID,
    gameKey: 'least-showdown',
    version: STORED_VERSION,
    dealCount: 1,
    table: seatedTable(),
    roundRecorded: false,
    updatedAt: new Date(),
  };
});

describe('designated spectators', () => {
  it('sees every seat hand and no closed deck, and gets no turn or show permission', async () => {
    const result = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: null });

    if (result.unchanged) throw new Error('expected the full view');
    const table = result.game.table as Record<string, unknown>;
    expect(table.allHands).toEqual({ [HOST]: seatedHandsOf(HOST), [GUEST]: seatedHandsOf(GUEST) });
    expect(table).not.toHaveProperty('closedDeck');
    expect(table).not.toHaveProperty('shuffledDeck');
    expect(table.myHand).toBeNull();
    expect(table.canShow).toBe(false);
  });

  it('answers an unchanged version at once, and re-sends the spectator view when the table moves', async () => {
    const unchanged = await pollLiveGame(store, {
      matchId: MATCH_ID,
      userId: SPECTATOR,
      knownVersion: STORED_VERSION,
    });
    expect(unchanged).toEqual({ unchanged: true, version: STORED_VERSION });

    const moved = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: STORED_VERSION - 1 });
    if (moved.unchanged) throw new Error('expected the full view');
    expect(moved.game.table).toHaveProperty('allHands');
  });

  it('refuses a move and writes nothing', async () => {
    const code = await errorCodeOf(() =>
      playLiveMove(store, {
        matchId: MATCH_ID,
        userId: SPECTATOR,
        expectedVersion: STORED_VERSION,
        move: { type: 'show' },
      })
    );

    expect(code).toBe('FORBIDDEN');
    expect(games.findOneAndReplace).not.toHaveBeenCalled();
    expect(stored?.version).toBe(STORED_VERSION);
  });

  it('gives a seated player who is also listed as a spectator the spectator view, and refuses that seat a move', async () => {
    findMatch.mockResolvedValue(matchDoc([HOST], true));

    const result = await pollLiveGame(store, { matchId: MATCH_ID, userId: HOST, knownVersion: null });
    if (result.unchanged) throw new Error('expected the full view');
    expect(result.game.table).toHaveProperty('allHands');
    expect((result.game.table as { myHand: unknown }).myHand).toBeNull();

    const code = await errorCodeOf(() =>
      playLiveMove(store, { matchId: MATCH_ID, userId: HOST, expectedVersion: STORED_VERSION, move: { type: 'show' } })
    );
    expect(code).toBe('FORBIDDEN');
  });
});

function closedDeckOfStored(): string[] {
  return (stored?.table as { closedDeck: string[] }).closedDeck;
}

describe('the spectators-see-hands setting', () => {
  it('is off by default, so a designated spectator keeps the player view', async () => {
    findMatch.mockResolvedValue(matchDoc());

    const result = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: null });

    if (result.unchanged) throw new Error('expected the full view');
    expect(result.game.spectatorsSeeHands).toBe(false);
    expect(result.game.table).not.toHaveProperty('allHands');
    expect(result.game.table).not.toHaveProperty('upcomingCards');
  });

  it('gives a designated spectator the next five closed cards, and tells everyone the setting is on', async () => {
    const spectator = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: null });
    const seat = await pollLiveGame(store, { matchId: MATCH_ID, userId: HOST, knownVersion: null });
    const outsider = await pollLiveGame(store, { matchId: MATCH_ID, userId: OUTSIDER, knownVersion: null });

    if (spectator.unchanged || seat.unchanged || outsider.unchanged) throw new Error('expected the full view');
    expect(spectator.game.spectatorsSeeHands).toBe(true);
    expect((spectator.game.table as { upcomingCards: string[] }).upcomingCards).toEqual(closedDeckOfStored().slice(0, 5));
    expect(seat.game.spectatorsSeeHands).toBe(true);
    expect(outsider.game.spectatorsSeeHands).toBe(true);
  });

  it('never gives a seat or another viewer the upcoming cards', async () => {
    const seat = await pollLiveGame(store, { matchId: MATCH_ID, userId: HOST, knownVersion: null });
    const outsider = await pollLiveGame(store, { matchId: MATCH_ID, userId: OUTSIDER, knownVersion: null });

    if (seat.unchanged || outsider.unchanged) throw new Error('expected the full view');
    expect(seat.game.table).not.toHaveProperty('upcomingCards');
    expect(outsider.game.table).not.toHaveProperty('upcomingCards');
  });

  it('shows a toggle on the next poll, because the toggle moves the table version', async () => {
    findMatch.mockResolvedValue(matchDoc());
    const beforeToggle = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: STORED_VERSION });
    expect(beforeToggle).toEqual({ unchanged: true, version: STORED_VERSION });

    findMatch.mockResolvedValue(matchDoc([SPECTATOR], true));
    await bumpLiveGameVersion(store, MATCH_ID);
    const afterToggle = await pollLiveGame(store, { matchId: MATCH_ID, userId: SPECTATOR, knownVersion: STORED_VERSION });

    expect(games.updateOne).toHaveBeenCalledWith(
      { _id: MATCH_ID },
      expect.objectContaining({ $inc: { version: 1 } }),
      { upsert: true }
    );
    if (afterToggle.unchanged) throw new Error('expected the toggle to reach the poll');
    expect(afterToggle.game.spectatorsSeeHands).toBe(true);
    expect(afterToggle.game.table).toHaveProperty('allHands');
  });
});

describe('seated players and other viewers', () => {
  it('keeps a seated player to their own hand, with no spectator view', async () => {
    const result = await pollLiveGame(store, { matchId: MATCH_ID, userId: HOST, knownVersion: null });

    if (result.unchanged) throw new Error('expected the full view');
    const table = result.game.table as { myHand: string[]; allHands?: unknown };
    expect(table.myHand).toEqual(seatedHandsOf(HOST));
    expect(table).not.toHaveProperty('allHands');
  });

  it('shows no hand to a viewer who can watch but is neither seated nor a spectator', async () => {
    const result = await pollLiveGame(store, { matchId: MATCH_ID, userId: OUTSIDER, knownVersion: null });

    if (result.unchanged) throw new Error('expected the full view');
    const table = result.game.table as { myHand: unknown; allHands?: unknown };
    expect(table.myHand).toBeNull();
    expect(table).not.toHaveProperty('allHands');
  });

  it('refuses a viewer who may not watch the match, with the same forbidden answer as before', async () => {
    canWatch.value = false;

    expect(await errorCodeOf(() => pollLiveGame(store, { matchId: MATCH_ID, userId: OUTSIDER, knownVersion: null }))).toBe(
      'FORBIDDEN'
    );
    expect(
      await errorCodeOf(() => pollLiveGame(store, { matchId: MATCH_ID, userId: OUTSIDER, knownVersion: STORED_VERSION - 1 }))
    ).toBe('FORBIDDEN');
  });
});
