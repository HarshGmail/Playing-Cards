import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { ObjectId } from 'mongodb';

interface StoredUser {
  _id: ObjectId;
  email: string;
}

const OWNER: StoredUser = { _id: new ObjectId(), email: 'maddalaharshvardhan@gmail.com' };
const CREATOR: StoredUser = { _id: new ObjectId(), email: 'creator@example.com' };
const FRIEND_ID = new ObjectId().toString();
const STRANGER_ID = new ObjectId().toString();

const createMatch = vi.fn();
const viewerAndFriendIds = vi.fn();

vi.mock('@/lib/auth/jwt', () => ({ verifyJwt: async () => null }));
vi.mock('@/lib/db/collections', () => ({
  getMatches: async () => ({}),
  getUsers: async () => ({
    findOne: async (filter: { _id: ObjectId }) =>
      [OWNER, CREATOR].find((user) => user._id.equals(filter._id)) ?? null,
  }),
}));
vi.mock('@/lib/stats/friends', () => ({
  viewerAndFriendIds: (viewerId: string) => viewerAndFriendIds(viewerId),
}));
vi.mock('@/lib/matches/service', () => ({
  createMatch: (userId: string, input: unknown, options: unknown) => createMatch(userId, input, options),
  MatchServiceError: class MatchServiceError extends Error {
    constructor(
      readonly status: number,
      readonly code: string,
      message: string
    ) {
      super(message);
    }
  },
}));
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn() },
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { POST } = await import('./route');

function createMatchAs(requester: StoredUser, extra: Record<string, unknown> = {}) {
  const request = new NextRequest('https://app.test/api/matches', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-user-id': requester._id.toString() },
    body: JSON.stringify({
      name: 'Family night',
      creatorRole: 'score-and-play',
      rankPreference: 'lowest-first',
      tiebreakers: ['a', 'b', 'c'],
      players: [FRIEND_ID],
      ...extra,
    }),
  });
  return POST(request);
}

describe('POST /api/matches', () => {
  beforeEach(() => {
    createMatch.mockReset().mockResolvedValue({ id: 'm1', invitedCount: 0, addedDirectlyCount: 1 });
    viewerAndFriendIds
      .mockReset()
      .mockImplementation(async (viewerId: string) =>
        viewerId === CREATOR._id.toString() ? [viewerId, FRIEND_ID] : [viewerId]
      );
  });

  it('lets a creator who is not an app admin add a friend directly', async () => {
    const response = await createMatchAs(CREATOR, { addDirectly: true });

    expect(response.status).toBe(201);
    expect(createMatch.mock.calls[0][1]).toMatchObject({ addDirectly: true });
    expect(createMatch.mock.calls[0][2]).toEqual({ canAddDirectly: true });
  });

  it('refuses direct add of a non-friend with NOT_FRIENDS', async () => {
    const response = await createMatchAs(CREATOR, { addDirectly: true, players: [STRANGER_ID] });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body.code).toBe('NOT_FRIENDS');
    expect(createMatch).not.toHaveBeenCalled();
  });

  it('refuses direct add when any one of several players is not a friend', async () => {
    const response = await createMatchAs(CREATOR, {
      addDirectly: true,
      players: [FRIEND_ID, STRANGER_ID],
    });

    expect(response.status).toBe(403);
    expect(createMatch).not.toHaveBeenCalled();
  });

  it('does not grant direct add to an app admin for a non-friend', async () => {
    const response = await createMatchAs(OWNER, { addDirectly: true, players: [STRANGER_ID] });

    expect(response.status).toBe(403);
    expect(createMatch).not.toHaveBeenCalled();
  });

  it('invites non-friends when direct add was not requested', async () => {
    const response = await createMatchAs(CREATOR, { players: [STRANGER_ID] });

    expect(response.status).toBe(201);
    expect(createMatch.mock.calls[0][1]).toMatchObject({ addDirectly: false });
    expect(createMatch.mock.calls[0][2]).toEqual({ canAddDirectly: false });
  });
});
