import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ObjectId } from 'mongodb';
import { updateMatchSettingsSchema } from '@/lib/schemas/match';

const findOne = vi.fn();
const updateOne = vi.fn();
const CREATOR = new ObjectId().toString();
const GUEST = new ObjectId().toString();
const MATCH_ID = new ObjectId().toString();

vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({ findOne, updateOne }),
  getScores: async () => ({}),
  getUsers: async () => ({}),
  getFriendships: async () => ({}),
}));
vi.mock('@/lib/db/client', () => ({ withTransaction: vi.fn() }));
vi.mock('@/lib/events/matchEvents', () => ({ onRoundsChanged: vi.fn(), onMatchEnded: vi.fn() }));
vi.mock('@/lib/notifications/roundScored', () => ({ notifyRoundScored: vi.fn() }));
vi.mock('@/lib/notifications/create', () => ({ notifyUsers: vi.fn() }));
vi.mock('@/lib/domain/matchInvites', () => ({ invitePlayersToMatch: vi.fn() }));
vi.mock('@/lib/stats/winProbability', () => ({ computeWinForecast: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logError: vi.fn() }));

const { updateMatchSettings, MatchServiceError } = await import('./service');

function matchDoc() {
  return {
    _id: new ObjectId(MATCH_ID),
    creatorId: CREATOR,
    name: 'Family night',
    nameLower: 'family night',
    rankPreference: 'lowest-first',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    targetRounds: null,
    tiebreakers: ['a', 'b', 'c'],
    roster: [],
    spectators: [],
    roundsPlayed: 0,
    version: 4,
    status: 'active',
    deletedAt: null,
  };
}

function settings(overrides: Record<string, unknown> = {}) {
  return updateMatchSettingsSchema.parse({
    name: 'Family night',
    rankPreference: 'lowest-first',
    gameType: 'other',
    gameLabel: 'Least Showdown',
    ...overrides,
  });
}

async function errorCodeOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (err) {
    return err instanceof MatchServiceError ? err.code : null;
  }
}

beforeEach(() => {
  findOne.mockReset().mockResolvedValue(matchDoc());
  updateOne.mockReset().mockResolvedValue({ modifiedCount: 1 });
});

describe('spectators-see-hands setting', () => {
  it('lets the creator turn the setting on and writes it to the match', async () => {
    await updateMatchSettings({
      matchId: MATCH_ID,
      userId: CREATOR,
      settings: settings({ spectatorsSeeHands: true }),
    });

    expect(updateOne).toHaveBeenCalledWith(
      { _id: expect.any(ObjectId) },
      expect.objectContaining({
        $set: expect.objectContaining({ spectatorsSeeHands: true }),
      })
    );
  });

  it('refuses anyone who is not the creator and writes nothing', async () => {
    const code = await errorCodeOf(() =>
      updateMatchSettings({
        matchId: MATCH_ID,
        userId: GUEST,
        settings: settings({ spectatorsSeeHands: true }),
      })
    );

    expect(code).toBe('FORBIDDEN');
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('leaves the stored setting alone when a save does not mention it', async () => {
    await updateMatchSettings({ matchId: MATCH_ID, userId: CREATOR, settings: settings() });

    const [, update] = updateOne.mock.calls[0];
    expect(update.$set).not.toHaveProperty('spectatorsSeeHands');
  });
});

describe('updateMatchSettingsSchema spectatorsSeeHands', () => {
  it('accepts a boolean and leaves the field out when it is not sent', () => {
    expect(settings({ spectatorsSeeHands: true }).spectatorsSeeHands).toBe(true);
    expect(settings({ spectatorsSeeHands: false }).spectatorsSeeHands).toBe(false);
    expect(settings().spectatorsSeeHands).toBeUndefined();
  });

  it('refuses anything that is not a boolean', () => {
    expect(
      updateMatchSettingsSchema.safeParse({
        name: 'Family night',
        rankPreference: 'lowest-first',
        gameType: 'other',
        gameLabel: 'Least Showdown',
        spectatorsSeeHands: 'yes',
      }).success
    ).toBe(false);
  });
});
