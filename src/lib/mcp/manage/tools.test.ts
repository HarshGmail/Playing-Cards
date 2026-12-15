import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ObjectId } from 'mongodb';
import type { RegisteredTool } from '../toolKit';

const findUsersByUsername = vi.fn();
const editRoundScores = vi.fn();
const renameMatch = vi.fn();
const deleteMatch = vi.fn();
const viewerAndFriendIds = vi.fn();
const canWatchMatch = vi.fn();
const notifyUser = vi.fn();
const matchUpdateOne = vi.fn();
const matchDeleteOne = vi.fn();
const matchDeleteMany = vi.fn();
const matchesById = new Map<string, Record<string, unknown>>();
const usersById = new Map<string, Record<string, unknown>>();

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({
    findOne: async (filter: { _id: { toHexString(): string } }) => matchesById.get(String(filter._id)) ?? null,
    updateOne: (...args: unknown[]) => matchUpdateOne(...args),
    deleteOne: (...args: unknown[]) => matchDeleteOne(...args),
    deleteMany: (...args: unknown[]) => matchDeleteMany(...args),
  }),
  getUsers: async () => ({
    findOne: async (filter: { _id: { toHexString(): string } }) => usersById.get(String(filter._id)) ?? null,
  }),
  getMatchInvites: async () => ({ updateMany: vi.fn(async () => ({})) }),
}));
vi.mock('@/lib/db/client', () => ({
  withTransaction: async (work: (session: undefined) => Promise<unknown>) => work(undefined),
}));
vi.mock('@/lib/notifications/create', () => ({
  notifyUser: (...args: unknown[]) => notifyUser(...args),
  notifyMany: vi.fn(async () => undefined),
  notifyUsers: vi.fn(async () => undefined),
}));
vi.mock('@/lib/stats/friends', () => ({
  viewerAndFriendIds: (viewerId: string) => viewerAndFriendIds(viewerId),
}));
vi.mock('@/lib/api/viewableMatch', () => ({
  canWatchMatch: (match: unknown, userId: string) => canWatchMatch(match, userId),
}));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));
vi.mock('@/lib/matches/service', () => {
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
    MatchServiceError: FakeMatchServiceError,
    findUsersByUsername: (usernames: string[]) => findUsersByUsername(usernames),
    editRoundScores: (input: unknown) => editRoundScores(input),
    renameMatch: (input: unknown) => renameMatch(input),
    deleteMatch: (input: unknown) => deleteMatch(input),
  };
});

const { manageMcpTools } = await import('./tools');
const { MatchServiceError } = await import('@/lib/matches/service');

const CREATOR = new ObjectId().toHexString();
const OTHER_CREATOR = new ObjectId().toHexString();
const MATCH_ID = new ObjectId().toHexString();
const CONTEXT = { userId: CREATOR, origin: 'https://app.test' };
const ALICE = { userId: new ObjectId().toHexString(), username: 'alice', name: 'Alice' };
const BOB = { userId: new ObjectId().toHexString(), username: 'bob', name: 'Bob' };
const FRIEND = { userId: new ObjectId().toHexString(), username: 'friend', name: 'Friend Person' };
const STRANGER = { userId: new ObjectId().toHexString(), username: 'stranger', name: 'Stranger' };
const KNOWN_PLAYERS = [ALICE, BOB, FRIEND, STRANGER];
const NOT_FRIENDS = 'Only friends can be added directly. Invite everyone else.';

function matchDoc(overrides: Record<string, unknown> = {}) {
  return {
    _id: new ObjectId(MATCH_ID),
    name: 'Friday night',
    creatorId: CREATOR,
    status: 'active',
    deletedAt: null,
    roster: [
      { userId: CREATOR, userName: 'Creator', joinedAtRound: 1, status: 'active', dnfAfterRound: null, order: 0 },
    ],
    roundsPlayed: 2,
    version: 4,
    tiebreakers: [],
    rankPreference: 'lowest-first',
    ...overrides,
  };
}

function givenVisibleMatch(overrides: Record<string, unknown> = {}) {
  matchesById.set(MATCH_ID, matchDoc(overrides));
  canWatchMatch.mockResolvedValue(true);
}

async function run(tool: RegisteredTool, args: Record<string, unknown>) {
  return tool.handler(CONTEXT, z.object(tool.inputSchema).parse(args));
}

describe('manage tools', () => {
  beforeEach(() => {
    matchesById.clear();
    usersById.clear();
    usersById.set(CREATOR, { _id: new ObjectId(CREATOR), username: 'creator', name: 'Creator One' });
    usersById.set(FRIEND.userId, { _id: new ObjectId(FRIEND.userId), username: 'friend', name: 'Friend Person' });
    findUsersByUsername.mockReset().mockImplementation(async (usernames: string[]) =>
      KNOWN_PLAYERS.filter((player) => usernames.includes(player.username))
    );
    editRoundScores.mockReset();
    renameMatch.mockReset();
    deleteMatch.mockReset();
    viewerAndFriendIds.mockReset().mockResolvedValue([CREATOR, FRIEND.userId]);
    canWatchMatch.mockReset().mockResolvedValue(true);
    notifyUser.mockReset().mockResolvedValue(undefined);
    matchUpdateOne.mockReset().mockResolvedValue({});
    matchDeleteOne.mockReset();
    matchDeleteMany.mockReset();
  });

  describe('edit_round_scores', () => {
    it('passes the validated scores to the service and returns the edited round', async () => {
      givenVisibleMatch();
      editRoundScores.mockResolvedValue({ matchId: MATCH_ID, round: 2, scoreCount: 2, version: 5 });

      const result = await run(manageMcpTools.edit_round_scores, {
        match_id: MATCH_ID,
        round: 2,
        scores: [
          { username: ' Alice ', value: 12 },
          { username: 'BOB', value: 7 },
        ],
      });

      expect(editRoundScores).toHaveBeenCalledWith({
        matchId: MATCH_ID,
        userId: CREATOR,
        round: 2,
        edit: {
          scores: [
            { playerId: ALICE.userId, value: 12 },
            { playerId: BOB.userId, value: 7 },
          ],
          dnfPlayerIds: [],
        },
      });
      expect(result).toEqual({
        match_id: MATCH_ID,
        round: 2,
        version: 5,
        scores: [
          { username: 'alice', value: 12 },
          { username: 'bob', value: 7 },
        ],
        dnf_usernames: [],
      });
    });

    it('passes players who dropped out as DNF ids', async () => {
      givenVisibleMatch();
      editRoundScores.mockResolvedValue({ matchId: MATCH_ID, round: 2, scoreCount: 1, version: 5 });

      await run(manageMcpTools.edit_round_scores, {
        match_id: MATCH_ID,
        round: 2,
        scores: [{ username: 'alice', value: 4 }],
        dnf_usernames: ['bob'],
      });

      expect(editRoundScores).toHaveBeenCalledWith(
        expect.objectContaining({
          edit: { scores: [{ playerId: ALICE.userId, value: 4 }], dnfPlayerIds: [BOB.userId] },
        })
      );
    });

    it('refuses a score for a username that is not a Playing Cards user', async () => {
      givenVisibleMatch();

      await expect(
        run(manageMcpTools.edit_round_scores, {
          match_id: MATCH_ID,
          round: 2,
          scores: [{ username: 'ghost', value: 4 }],
        })
      ).rejects.toThrow('Unknown username: ghost');
      expect(editRoundScores).not.toHaveBeenCalled();
    });

    it('refuses a score outside the app range before calling the service', async () => {
      givenVisibleMatch();

      await expect(
        run(manageMcpTools.edit_round_scores, {
          match_id: MATCH_ID,
          round: 2,
          scores: [{ username: 'alice', value: -1 }],
        })
      ).rejects.toThrow('greater than or equal to 0');
      expect(editRoundScores).not.toHaveBeenCalled();
    });

    it('shows the app error when the caller is not the creator', async () => {
      givenVisibleMatch({ creatorId: OTHER_CREATOR });
      editRoundScores.mockRejectedValue(new MatchServiceError(403, 'FORBIDDEN', 'Forbidden'));

      await expect(
        run(manageMcpTools.edit_round_scores, {
          match_id: MATCH_ID,
          round: 2,
          scores: [{ username: 'alice', value: 4 }],
        })
      ).rejects.toThrow('Forbidden');
    });
  });

  describe('rename_match', () => {
    it('trims the name and passes it to the service', async () => {
      givenVisibleMatch();
      renameMatch.mockResolvedValue({ matchId: MATCH_ID, name: 'Saturday cards', version: 5 });

      const result = await run(manageMcpTools.rename_match, {
        match_id: MATCH_ID,
        name: '  Saturday cards  ',
      });

      expect(renameMatch).toHaveBeenCalledWith({
        matchId: MATCH_ID,
        userId: CREATOR,
        name: 'Saturday cards',
      });
      expect(result).toEqual({ match_id: MATCH_ID, name: 'Saturday cards' });
    });

    it('refuses a name shorter than 3 characters', async () => {
      givenVisibleMatch();

      await expect(run(manageMcpTools.rename_match, { match_id: MATCH_ID, name: '  ab ' })).rejects.toThrow(
        'at least 3'
      );
      expect(renameMatch).not.toHaveBeenCalled();
    });

    it('refuses a name longer than 50 characters', async () => {
      givenVisibleMatch();

      await expect(
        run(manageMcpTools.rename_match, { match_id: MATCH_ID, name: 'x'.repeat(51) })
      ).rejects.toThrow('at most 50');
      expect(renameMatch).not.toHaveBeenCalled();
    });
  });

  describe('delete_match', () => {
    it('calls the service once and never removes the document', async () => {
      givenVisibleMatch();
      deleteMatch.mockResolvedValue({ matchId: MATCH_ID, deleted: true });

      const result = await run(manageMcpTools.delete_match, { match_id: MATCH_ID });

      expect(deleteMatch).toHaveBeenCalledTimes(1);
      expect(deleteMatch).toHaveBeenCalledWith({ matchId: MATCH_ID, userId: CREATOR });
      expect(matchDeleteOne).not.toHaveBeenCalled();
      expect(matchDeleteMany).not.toHaveBeenCalled();
      expect(result).toEqual({ match_id: MATCH_ID, deleted: true });
    });
  });

  describe('match not found', () => {
    it('answers an unknown match and a stranger\'s match the same way', async () => {
      const unknownMatchId = new ObjectId().toHexString();
      await expect(run(manageMcpTools.delete_match, { match_id: unknownMatchId })).rejects.toThrow(
        'Match not found.'
      );

      givenVisibleMatch();
      canWatchMatch.mockResolvedValue(false);
      await expect(run(manageMcpTools.delete_match, { match_id: MATCH_ID })).rejects.toThrow('Match not found.');
      await expect(
        run(manageMcpTools.edit_round_scores, { match_id: MATCH_ID, round: 1, scores: [{ username: 'alice', value: 1 }] })
      ).rejects.toThrow('Match not found.');

      expect(deleteMatch).not.toHaveBeenCalled();
      expect(editRoundScores).not.toHaveBeenCalled();
    });
  });

  describe('add_player_directly', () => {
    const addRequest = { match_id: MATCH_ID, username: 'friend' };

    it('adds a friend straight to the roster', async () => {
      givenVisibleMatch();

      const result = await run(manageMcpTools.add_player_directly, addRequest);

      expect(matchUpdateOne).toHaveBeenCalledWith(
        expect.objectContaining({ 'roster.userId': { $ne: FRIEND.userId } }),
        expect.objectContaining({ $push: expect.objectContaining({ roster: expect.objectContaining({ userName: 'Friend Person', status: 'active' }) }) }),
        expect.anything()
      );
      expect(result).toEqual({
        match_id: MATCH_ID,
        added: { username: 'friend', name: 'Friend Person' },
        joined_at_round: 3,
        status: 'added',
      });
    });

    it('sends exactly one added-to-match notification', async () => {
      givenVisibleMatch();

      await run(manageMcpTools.add_player_directly, addRequest);

      expect(notifyUser).toHaveBeenCalledTimes(1);
      expect(notifyUser).toHaveBeenCalledWith(
        FRIEND.userId,
        'added-to-match',
        expect.objectContaining({ matchId: MATCH_ID, matchName: 'Friday night', role: 'player' })
      );
    });

    it('refuses a player who is not a friend, and adds nothing', async () => {
      givenVisibleMatch();

      await expect(
        run(manageMcpTools.add_player_directly, { match_id: MATCH_ID, username: 'stranger' })
      ).rejects.toThrow(NOT_FRIENDS);
      expect(matchUpdateOne).not.toHaveBeenCalled();
      expect(notifyUser).not.toHaveBeenCalled();
    });

    it('refuses a caller who is not the creator, even for their own friend', async () => {
      givenVisibleMatch({ creatorId: OTHER_CREATOR });

      await expect(run(manageMcpTools.add_player_directly, addRequest)).rejects.toThrow('Forbidden');
      expect(viewerAndFriendIds).not.toHaveBeenCalled();
      expect(matchUpdateOne).not.toHaveBeenCalled();
      expect(notifyUser).not.toHaveBeenCalled();
    });

    it('refuses an unknown username', async () => {
      givenVisibleMatch();

      await expect(
        run(manageMcpTools.add_player_directly, { match_id: MATCH_ID, username: 'ghost' })
      ).rejects.toThrow('Unknown username: ghost');
      expect(notifyUser).not.toHaveBeenCalled();
    });
  });
});
