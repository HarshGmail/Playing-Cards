import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';

const findOneMatch = vi.fn();
const findOneGame = vi.fn();
const findOneAndReplace = vi.fn();
const recordRound = vi.fn();
const canWatchMatch = vi.fn();

class FakeMatchServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findOneMatch }),
  getOnlineShowdownGames: async () => ({ findOne: findOneGame, findOneAndReplace }),
}));
vi.mock('./service', () => ({
  MatchServiceError: FakeMatchServiceError,
  recordRound: (input: unknown) => recordRound(input),
}));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: (...args: unknown[]) => canWatchMatch(...args),
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const { cancelOnlineRound, dealOnlineRound, playOnlineTurn, pollOnlineGame, showOnline } =
  await import('./onlineShowdown');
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

beforeEach(() => {
  vi.clearAllMocks();
  findOneMatch.mockResolvedValue(matchDoc());
  findOneAndReplace.mockImplementation(async (_filter, replacement) => replacement);
  canWatchMatch.mockResolvedValue(true);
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
    expect(recordRound).toHaveBeenCalledWith(
      expect.objectContaining({
        matchId: MATCH_ID,
        enteredBy: SECOND,
        clientRoundId: `online-${MATCH_ID}-2`,
      })
    );
    const { scores } = recordRound.mock.calls[0][0] as {
      scores: Array<{ playerId: string; wrongShow?: boolean }>;
    };
    expect(scores.map((score) => score.playerId)).toEqual([HOST, SECOND, THIRD]);
    expect(view.table?.reveal?.hands[HOST]).toHaveLength(7);
  });

  it('refuses to score a round whose roster changed', async () => {
    findOneGame.mockResolvedValue(gameDoc());
    findOneMatch.mockResolvedValue(
      matchDoc({ roster: [rosterEntry(HOST, 0), rosterEntry(SECOND, 1)] })
    );
    expect(
      await rejectionCode(showOnline({ matchId: MATCH_ID, userId: SECOND, expectedVersion: 4 }))
    ).toBe('ROSTER_CHANGED');
    expect(recordRound).not.toHaveBeenCalled();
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
});
