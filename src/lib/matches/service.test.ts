import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObjectId } from 'mongodb';
import type { Match } from '@/lib/db/collections';

const findOneMatch = vi.fn();
const updateOne = vi.fn();
const insertMany = vi.fn();
const findOneScore = vi.fn();
const notifyRoundScored = vi.fn();
const onRoundsChanged = vi.fn();
const onMatchDeleted = vi.fn();

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne: findOneMatch, updateOne }),
  getScores: async () => ({ insertMany, findOne: findOneScore, find: () => ({ toArray: async () => [] }) }),
  getUsers: async () => ({}),
  getFriendships: async () => ({}),
}));
vi.mock('@/lib/db/client', () => ({ withTransaction: async (work: (session: undefined) => Promise<void>) => work(undefined) }));
vi.mock('@/lib/events/matchEvents', () => ({
  onRoundsChanged: (matchId: string) => onRoundsChanged(matchId),
  onMatchEnded: vi.fn(async () => undefined),
  onMatchDeleted: () => onMatchDeleted(),
}));
vi.mock('@/lib/notifications/roundScored', () => ({
  notifyRoundScored: (input: unknown) => notifyRoundScored(input),
}));
vi.mock('@/lib/notifications/create', () => ({ notifyUsers: vi.fn(async () => undefined) }));
vi.mock('@/lib/domain/matchInvites', () => ({ invitePlayersToMatch: vi.fn(async () => []) }));
vi.mock('@/lib/stats/winProbability', () => ({ computeWinForecast: vi.fn(async () => null) }));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const {
  submitRound,
  persistRoundScores,
  completeRoundRecording,
  deleteMatch,
  editRoundScores,
  renameMatch,
  MatchServiceError,
} = await import('./service');

const CREATOR = 'a'.repeat(24);
const SECOND = 'b'.repeat(24);
const THIRD = 'c'.repeat(24);
const STRANGER = 'd'.repeat(24);
const MATCH_ID = '64b000000000000000000001';

function rosterEntry(userId: string, status: 'active' | 'dnf' = 'active') {
  return { userId, userName: userId.slice(0, 4), joinedAtRound: 1, status, dnfAfterRound: null, order: 0 };
}

function matchDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(MATCH_ID),
    name: 'Friday night',
    creatorId: CREATOR,
    roster: [rosterEntry(CREATOR), rosterEntry(SECOND), rosterEntry(THIRD)],
    roundsPlayed: 2,
    version: 5,
    deletedAt: null,
    status: 'active',
    ...overrides,
  };
}

function allScores(playerIds: string[]) {
  return playerIds.map((playerId) => ({ playerId, value: 10 }));
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('expected the call to reject');
}

describe('submitRound', () => {
  beforeEach(() => {
    findOneMatch.mockReset();
    updateOne.mockReset();
    insertMany.mockReset();
    findOneScore.mockReset().mockResolvedValue(null);
    onRoundsChanged.mockReset().mockResolvedValue(undefined);
    notifyRoundScored.mockReset().mockResolvedValue(undefined);
    findOneMatch.mockResolvedValue(matchDoc());
  });

  it('rejects a round where an active player has no score', async () => {
    const err = await rejection(
      submitRound({ matchId: MATCH_ID, userId: CREATOR, scores: allScores([CREATOR, SECOND]) })
    );
    expect(err).toBeInstanceOf(MatchServiceError);
    expect(err).toMatchObject({ status: 400, code: 'INCOMPLETE_SCORES' });
    expect(insertMany).not.toHaveBeenCalled();
    expect(onRoundsChanged).not.toHaveBeenCalled();
  });

  it('rejects a score for someone who is not an active player', async () => {
    const err = await rejection(
      submitRound({
        matchId: MATCH_ID,
        userId: CREATOR,
        scores: allScores([CREATOR, SECOND, THIRD, STRANGER]),
      })
    );
    expect(err).toMatchObject({ status: 400, code: 'INVALID_PLAYERS' });
    expect(insertMany).not.toHaveBeenCalled();
  });

  it('rejects a player who dropped out of the match', async () => {
    findOneMatch.mockResolvedValue(matchDoc({ roster: [rosterEntry(CREATOR), rosterEntry(SECOND), rosterEntry(THIRD, 'dnf')] }));
    const err = await rejection(
      submitRound({ matchId: MATCH_ID, userId: CREATOR, scores: allScores([CREATOR, SECOND, THIRD]) })
    );
    expect(err).toMatchObject({ status: 400, code: 'INVALID_PLAYERS' });
  });

  it('refuses a round in a match that has fewer than two active players', async () => {
    findOneMatch.mockResolvedValue(matchDoc({ roster: [rosterEntry(CREATOR)] }));
    const err = await rejection(
      submitRound({ matchId: MATCH_ID, userId: CREATOR, scores: allScores([CREATOR]) })
    );
    expect(err).toMatchObject({ status: 409, code: 'NOT_ENOUGH_PLAYERS' });
  });

  it('refuses anyone but the creator', async () => {
    const err = await rejection(
      submitRound({ matchId: MATCH_ID, userId: SECOND, scores: allScores([CREATOR, SECOND, THIRD]) })
    );
    expect(err).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('appends the next round, bumps the version and recomputes standings', async () => {
    const result = await submitRound({
      matchId: MATCH_ID,
      userId: CREATOR,
      scores: allScores([CREATOR, SECOND, THIRD]),
    });

    expect(result).toEqual({ matchId: MATCH_ID, round: 3, scoreCount: 3, version: 6 });
    expect(insertMany.mock.calls[0][0][0]).toMatchObject({ matchId: MATCH_ID, round: 3, enteredBy: CREATOR });
    expect(updateOne.mock.calls[0][1]).toMatchObject({ $set: { roundsPlayed: 3 }, $inc: { version: 1 } });
    expect(notifyRoundScored).toHaveBeenCalledWith(expect.objectContaining({ round: 3, scoredBy: CREATOR }));
    expect(onRoundsChanged).toHaveBeenCalledWith(MATCH_ID);
  });

  it('stores the wrong-show flag and the client round id on the scores', async () => {
    await submitRound({
      matchId: MATCH_ID,
      userId: CREATOR,
      scores: [
        { playerId: CREATOR, value: 58, wrongShow: true },
        { playerId: SECOND, value: 8 },
        { playerId: THIRD, value: 20 },
      ],
      clientRoundId: 'round-abc',
    });
    const [creatorScore, secondScore] = insertMany.mock.calls[0][0];
    expect(creatorScore).toMatchObject({ wrongShow: true, clientRoundId: 'round-abc' });
    expect(secondScore.wrongShow).toBeUndefined();
  });

  it('does not record a retried round twice', async () => {
    findOneScore.mockResolvedValue({ round: 3 });
    const result = await submitRound({
      matchId: MATCH_ID,
      userId: CREATOR,
      scores: allScores([CREATOR, SECOND, THIRD]),
      clientRoundId: 'round-abc',
    });
    expect(result).toMatchObject({ round: 3, version: 5 });
    expect(insertMany).not.toHaveBeenCalled();
    expect(onRoundsChanged).not.toHaveBeenCalled();
  });
});

describe('persistRoundScores and completeRoundRecording', () => {
  function persistInput(overrides: Record<string, unknown> = {}) {
    return {
      match: matchDoc() as unknown as Match,
      matchId: MATCH_ID,
      enteredBy: CREATOR,
      scores: allScores([CREATOR, SECOND, THIRD]),
      ...overrides,
    };
  }

  beforeEach(() => {
    findOneMatch.mockReset();
    updateOne.mockReset();
    insertMany.mockReset();
    findOneScore.mockReset().mockResolvedValue(null);
    onRoundsChanged.mockReset().mockResolvedValue(undefined);
    notifyRoundScored.mockReset().mockResolvedValue(undefined);
  });

  it('saves the round and bumps the match without running the after-round side effects', async () => {
    const persisted = await persistRoundScores(persistInput());
    expect(persisted).toMatchObject({ isNewRound: true, submitted: { matchId: MATCH_ID, round: 3, version: 6 } });
    expect(insertMany).toHaveBeenCalledTimes(1);
    expect(updateOne.mock.calls[0][1]).toMatchObject({ $set: { roundsPlayed: 3 }, $inc: { version: 1 } });
    expect(notifyRoundScored).not.toHaveBeenCalled();
    expect(onRoundsChanged).not.toHaveBeenCalled();
  });

  it('notifies players and recomputes standings once the round is saved', async () => {
    const persisted = await persistRoundScores(persistInput());
    await completeRoundRecording(persisted);
    expect(notifyRoundScored).toHaveBeenCalledWith(expect.objectContaining({ round: 3, scoredBy: CREATOR }));
    expect(onRoundsChanged).toHaveBeenCalledWith(MATCH_ID);
  });

  it('skips the after-round side effects for a retried round', async () => {
    findOneScore.mockResolvedValue({ round: 3 });
    const persisted = await persistRoundScores(persistInput({ clientRoundId: 'round-abc' }));
    expect(persisted).toMatchObject({ isNewRound: false, submitted: { round: 3, version: 5 } });
    await completeRoundRecording(persisted);
    expect(notifyRoundScored).not.toHaveBeenCalled();
    expect(onRoundsChanged).not.toHaveBeenCalled();
  });
});

describe('match management', () => {
  const SETTINGS_MATCH = {
    rankPreference: 'lowest-first',
    tiebreakers: ['more-consistent', 'lower-average', 'less-consistent'],
    gameType: 'least-count',
  };

  beforeEach(() => {
    findOneMatch.mockReset().mockResolvedValue(matchDoc(SETTINGS_MATCH));
    updateOne.mockReset().mockResolvedValue({});
    onMatchDeleted.mockReset().mockResolvedValue(undefined);
    onRoundsChanged.mockReset().mockResolvedValue(undefined);
  });

  it('refuses a non-creator who tries to delete, and changes nothing', async () => {
    const error = await rejection(deleteMatch({ matchId: MATCH_ID, userId: STRANGER }));

    expect(error).toBeInstanceOf(MatchServiceError);
    expect((error as InstanceType<typeof MatchServiceError>).status).toBe(403);
    expect(updateOne).not.toHaveBeenCalled();
    expect(onMatchDeleted).not.toHaveBeenCalled();
  });

  it('soft-deletes the match for the creator by setting deletedAt', async () => {
    await expect(deleteMatch({ matchId: MATCH_ID, userId: CREATOR })).resolves.toEqual({
      matchId: MATCH_ID,
      deleted: true,
    });

    expect(updateOne).toHaveBeenCalledTimes(1);
    expect(updateOne.mock.calls[0][1]).toEqual({ $set: { deletedAt: expect.any(Date) }, $inc: { version: 1 } });
    expect(onMatchDeleted).toHaveBeenCalledTimes(1);
  });

  it('refuses a non-creator who tries to rename, and changes nothing', async () => {
    const error = await rejection(renameMatch({ matchId: MATCH_ID, userId: STRANGER, name: 'New name' }));

    expect((error as InstanceType<typeof MatchServiceError>).status).toBe(403);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('renames only the name and keeps the game and ranking', async () => {
    await expect(renameMatch({ matchId: MATCH_ID, userId: CREATOR, name: 'Saturday cards' })).resolves.toEqual({
      matchId: MATCH_ID,
      name: 'Saturday cards',
      version: 6,
    });

    const update = updateOne.mock.calls[0][1].$set;
    expect(update).toMatchObject({
      name: 'Saturday cards',
      nameLower: 'saturday cards',
      rankPreference: 'lowest-first',
      gameType: 'least-count',
      gameLabel: null,
      targetRounds: null,
    });
    expect(onRoundsChanged).not.toHaveBeenCalled();
  });

  it('refuses a non-creator who tries to edit a round, and changes nothing', async () => {
    const error = await rejection(
      editRoundScores({
        matchId: MATCH_ID,
        userId: STRANGER,
        round: 1,
        edit: { scores: [{ playerId: CREATOR, value: 3 }], dnfPlayerIds: [] },
      })
    );

    expect((error as InstanceType<typeof MatchServiceError>).status).toBe(403);
    expect(updateOne).not.toHaveBeenCalled();
  });
});
