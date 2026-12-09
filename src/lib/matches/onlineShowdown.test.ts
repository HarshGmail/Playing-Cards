import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const findOneMatch = vi.fn();
const findOneGame = vi.fn();
const findOneAndReplace = vi.fn();
const persistRoundScores = vi.fn();
const completeRoundRecording = vi.fn();
const canWatchMatch = vi.fn();
const replaceRoundHistory = vi.fn();
const createRoundHistoryIndexes = vi.fn();

class FakeMatchServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

const watchGames = vi.fn();
const closeChangeStream = vi.fn(async () => {});

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findOneMatch }),
  getLiveGames: async () => ({}),
  getOnlineShowdownGames: async () => ({
    findOne: findOneGame,
    findOneAndReplace,
    watch: (pipeline: unknown) => watchGames(pipeline),
  }),
  getOnlineShowdownRounds: async () => ({
    replaceOne: replaceRoundHistory,
    createIndexes: createRoundHistoryIndexes,
  }),
}));
vi.mock('./service', () => ({
  MatchServiceError: FakeMatchServiceError,
  persistRoundScores: (input: unknown) => persistRoundScores(input),
  completeRoundRecording: (persisted: unknown) => completeRoundRecording(persisted),
}));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: (...args: unknown[]) => canWatchMatch(...args),
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const {
  cancelOnlineRound,
  dealOnlineRound,
  LONG_POLL_TIMEOUT_MS,
  playOnlineTurn,
  pollOnlineGame,
  showOnline,
} = await import('./onlineShowdown');
const { startRound } = await import('@/lib/domain/onlineShowdown');
const { buildShoe, rankOf } = await import('@/lib/cards/showdownCards');

const MATCH_ID = '64b000000000000000000001';
const HOST = 'a'.repeat(24);
const SECOND = 'b'.repeat(24);
const THIRD = 'c'.repeat(24);

function rosterEntry(userId: string, order: number) {
  return {
    userId,
    userName: userId.slice(0, 4),
    joinedAtRound: 1,
    status: 'active',
    dnfAfterRound: null,
    order,
  };
}

function matchDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(MATCH_ID),
    creatorId: HOST,
    gameType: 'other',
    gameLabel: 'Least Showdown',
    playMode: 'online',
    deckCount: 1,
    roster: [rosterEntry(HOST, 0), rosterEntry(SECOND, 1), rosterEntry(THIRD, 2)],
    roundsPlayed: 1,
    status: 'active',
    deletedAt: null,
    ...overrides,
  };
}

function gameDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: MATCH_ID,
    matchId: MATCH_ID,
    version: 4,
    dealCount: 2,
    table: startRound({
      round: 2,
      dealNumber: 2,
      decks: 1,
      seats: [HOST, SECOND, THIRD],
      shuffledDeck: buildShoe(1),
    }),
    roundRecorded: false,
    updatedAt: new Date(),
    ...overrides,
  };
}

function legalPutDownFor(playerId: string) {
  const table = gameDoc().table;
  const card = table.hands[playerId][0];
  const matchesOpenCard = rankOf(card) === rankOf(table.openPile[0]);
  return { discard: [card], pick: matchesOpenCard ? null : ('closed' as const) };
}

async function rejectionCode(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (err) {
    return (err as { code?: string }).code ?? null;
  }
}

function persistedRoundFrom(input: {
  match: { roundsPlayed: number; version: number };
  matchId: string;
  enteredBy: string;
  scores: unknown[];
  clientRoundId?: string;
}) {
  return {
    ...input,
    submitted: {
      matchId: input.matchId,
      round: input.match.roundsPlayed + 1,
      scoreCount: input.scores.length,
      version: input.match.version + 1,
    },
    isNewRound: true,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  watchGames.mockImplementation(() => ({ on: vi.fn(), close: closeChangeStream }));
  findOneMatch.mockResolvedValue(matchDoc());
  findOneAndReplace.mockImplementation(async (_filter, replacement) => replacement);
  canWatchMatch.mockResolvedValue(true);
  persistRoundScores.mockImplementation(async (input) => persistedRoundFrom(input));
  completeRoundRecording.mockResolvedValue(undefined);
  replaceRoundHistory.mockResolvedValue({});
  createRoundHistoryIndexes.mockResolvedValue([]);
});

describe('pollOnlineGame', () => {
  it('answers "unchanged" without loading the match when the version matches', async () => {
    findOneGame.mockResolvedValue(null);
    const result = await pollOnlineGame({ matchId: MATCH_ID, userId: SECOND, knownVersion: 4 });
    expect(result).toEqual({ unchanged: true, version: 4 });
    expect(findOneGame).toHaveBeenCalledWith({ _id: MATCH_ID, version: { $ne: 4 } });
    expect(findOneMatch).not.toHaveBeenCalled();
  });

  it('returns only the viewer hand when the table changed', async () => {
    const game = gameDoc();
    findOneGame.mockResolvedValue(game);
    const result = await pollOnlineGame({ matchId: MATCH_ID, userId: SECOND, knownVersion: 3 });
    expect(result.unchanged).toBe(false);
    if (result.unchanged) return;
    expect(result.game.table?.myHand).toEqual(game.table.hands[SECOND]);
    expect(JSON.stringify(result.game)).not.toContain(`"${game.table.hands[HOST][0]}"`);
  });

  it('refuses viewers who cannot watch the match', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    canWatchMatch.mockResolvedValue(false);
    expect(
      await rejectionCode(
        pollOnlineGame({ matchId: MATCH_ID, userId: 'z'.repeat(24), knownVersion: null })
      )
    ).toBe('FORBIDDEN');
  });

  it('answers a long poll with the viewer view as soon as the version moved', async () => {
    const game = gameDoc();
    findOneGame.mockResolvedValue(game);
    const result = await pollOnlineGame({
      matchId: MATCH_ID,
      userId: SECOND,
      knownVersion: 3,
      wait: true,
    });
    expect(result.unchanged).toBe(false);
    if (result.unchanged) return;
    expect(result.game.table?.myHand).toEqual(game.table.hands[SECOND]);
    expect(closeChangeStream).toHaveBeenCalledOnce();
  });

  it('holds a long poll until the timeout, then answers unchanged', async () => {
    vi.useFakeTimers();
    try {
      findOneGame.mockResolvedValue(gameDoc());
      const pending = pollOnlineGame({
        matchId: MATCH_ID,
        userId: SECOND,
        knownVersion: 4,
        wait: true,
      });
      await vi.advanceTimersByTimeAsync(LONG_POLL_TIMEOUT_MS);
      expect(await pending).toEqual({ unchanged: true, version: 4 });
      expect(closeChangeStream).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses a long poll from a viewer who cannot watch, before holding anything', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    canWatchMatch.mockResolvedValue(false);
    expect(
      await rejectionCode(
        pollOnlineGame({
          matchId: MATCH_ID,
          userId: 'z'.repeat(24),
          knownVersion: 4,
          wait: true,
        })
      )
    ).toBe('FORBIDDEN');
    expect(watchGames).not.toHaveBeenCalled();
  });
});

describe('dealOnlineRound', () => {
  it('lets only the host deal, and rotates the first player by round', async () => {
    findOneGame.mockResolvedValue(null);
    expect(
      await rejectionCode(
        dealOnlineRound({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 0 })
      )
    ).toBe('FORBIDDEN');
    const view = await dealOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 0 });
    expect(view.table?.firstPlayerId).toBe(SECOND);
    expect(view.table?.myHand).toHaveLength(7);
    expect(findOneAndReplace).toHaveBeenCalledWith(
      { _id: MATCH_ID, version: 0 },
      expect.objectContaining({ version: 1, dealCount: 1 }),
      { upsert: true, returnDocument: 'after' }
    );
  });

  it('rejects a stale version and a deal while a round is in play', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    expect(
      await rejectionCode(dealOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 3 }))
    ).toBe('STALE_TABLE');
    expect(
      await rejectionCode(dealOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 4 }))
    ).toBe('ROUND_IN_PROGRESS');
  });

  it('refuses matches that are not played online', async () => {
    findOneMatch.mockResolvedValue(matchDoc({ playMode: undefined }));
    findOneGame.mockResolvedValue(null);
    expect(
      await rejectionCode(dealOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 0 }))
    ).toBe('NOT_ONLINE');
  });
});

describe('playOnlineTurn', () => {
  it('writes the move filtered on the version it was based on', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    const view = await playOnlineTurn({
      matchId: MATCH_ID,
      userId: SECOND,
      expectedVersion: 4,
      move: legalPutDownFor(SECOND),
    });
    expect(findOneAndReplace).toHaveBeenCalledWith(
      { _id: MATCH_ID, version: 4 },
      expect.objectContaining({ version: 5 }),
      { upsert: false, returnDocument: 'after' }
    );
    expect(view.table?.turnPlayerId).not.toBe(SECOND);
  });

  it('turns a lost race into a stale-table conflict', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    findOneAndReplace.mockResolvedValue(null);
    const code = await rejectionCode(
      playOnlineTurn({
        matchId: MATCH_ID,
        userId: SECOND,
        expectedVersion: 4,
        move: legalPutDownFor(SECOND),
      })
    );
    expect(code).toBe('STALE_TABLE');
  });

  it('rejects a move out of turn', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    const card = gameDoc().table.hands[THIRD][0];
    expect(
      await rejectionCode(
        playOnlineTurn({
          matchId: MATCH_ID,
          userId: THIRD,
          expectedVersion: 4,
          move: { discard: [card], pick: 'closed' },
        })
      )
    ).toBe('NOT_YOUR_TURN');
  });
});

describe('showOnline', () => {
  it('reveals and records the round through the shared round pipeline', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    const view = await showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 });
    expect(view.phase).toBe('revealed');
    expect(persistRoundScores).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: MATCH_ID,
        enteredBy: SECOND,
        clientRoundId: `online-${MATCH_ID}-2`,
      })
    );
    const { scores } = persistRoundScores.mock.calls[0][0] as {
      scores: Array<{ playerId: string; wrongShow?: boolean }>;
    };
    expect(scores.map((score) => score.playerId)).toEqual([HOST, SECOND, THIRD]);
    expect(completeRoundRecording).toHaveBeenCalledTimes(1);
    expect(view.table?.reveal?.hands[HOST]).toHaveLength(7);
  });

  it('marks the round recorded before the slow after-round side effects run', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    await showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 });
    const recordedWrite = findOneAndReplace.mock.calls.findIndex(
      ([, replacement]) => (replacement as { roundRecorded: boolean }).roundRecorded === true
    );
    expect(recordedWrite).toBeGreaterThanOrEqual(0);
    expect(findOneAndReplace.mock.invocationCallOrder[recordedWrite]).toBeLessThan(
      completeRoundRecording.mock.invocationCallOrder[0]
    );
  });

  it('keeps the Show successful when the after-round side effects fail', async () => {
    const { logError } = await import('@/lib/logger');
    const sideEffectFailure = new Error('notification outage');
    completeRoundRecording.mockRejectedValue(sideEffectFailure);
    findOneGame.mockResolvedValue(gameDoc());
    const view = await showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 });
    expect(view.phase).toBe('revealed');
    expect(view.roundRecorded).toBe(true);
    expect(logError).toHaveBeenCalledWith('online-round', sideEffectFailure);
  });

  it('saves the round history by deal id once the reveal is stored', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    await showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 });
    expect(replaceRoundHistory).toHaveBeenCalledWith(
      { _id: `${MATCH_ID}:2` },
      expect.objectContaining({ _id: `${MATCH_ID}:2`, outcome: 'show', matchId: MATCH_ID }),
      { upsert: true }
    );
    const savedOrder = replaceRoundHistory.mock.invocationCallOrder[0];
    const revealWrite = findOneAndReplace.mock.calls.findIndex(
      ([, replacement]) => (replacement as { table: { reveal: unknown } }).table?.reveal
    );
    expect(savedOrder).toBeGreaterThan(findOneAndReplace.mock.invocationCallOrder[revealWrite]);
  });

  it('keeps the Show successful when the round history cannot be saved', async () => {
    const { logError } = await import('@/lib/logger');
    const historyFailure = new Error('history outage');
    replaceRoundHistory.mockRejectedValue(historyFailure);
    findOneGame.mockResolvedValue(gameDoc());
    const view = await showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 });
    expect(view.phase).toBe('revealed');
    expect(logError).toHaveBeenCalledWith('online-round-history', historyFailure);
  });

  it('refuses to score a round whose roster changed', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    findOneMatch.mockResolvedValue(
      matchDoc({ roster: [rosterEntry(HOST, 0), rosterEntry(SECOND, 1)] })
    );
    expect(
      await rejectionCode(showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 }))
    ).toBe('ROSTER_CHANGED');
    expect(persistRoundScores).not.toHaveBeenCalled();
    expect(completeRoundRecording).not.toHaveBeenCalled();
  });
});

describe('cancelOnlineRound', () => {
  it('clears the table for the host only', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    expect(
      await rejectionCode(
        cancelOnlineRound({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 })
      )
    ).toBe('FORBIDDEN');
    const view = await cancelOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 4 });
    expect(view.phase).toBe('idle');
  });

  it('saves the cancelled deal to the round history', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    await cancelOnlineRound({ matchId: MATCH_ID, userId: HOST, expectedVersion: 4 });
    expect(replaceRoundHistory).toHaveBeenCalledWith(
      { _id: `${MATCH_ID}:2` },
      expect.objectContaining({ outcome: 'cancelled', show: null }),
      { upsert: true }
    );
  });
});
