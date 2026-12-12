import { describe, it, expect, vi, beforeEach } from 'vitest';

const viewerAndFriendIds = vi.fn();

vi.mock('@/lib/stats/friends', () => ({
  viewerAndFriendIds: (viewerId: string) => viewerAndFriendIds(viewerId),
}));

const { canAddPlayersDirectly } = await import('./directAdd');

const CREATOR = 'a'.repeat(24);
const FRIEND = 'b'.repeat(24);
const SECOND_FRIEND = 'c'.repeat(24);
const STRANGER = 'd'.repeat(24);

describe('canAddPlayersDirectly', () => {
  beforeEach(() => {
    viewerAndFriendIds.mockReset().mockResolvedValue([CREATOR, FRIEND, SECOND_FRIEND]);
  });

  it('allows the creator to add a friend', async () => {
    const allowed = await canAddPlayersDirectly({
      requesterId: CREATOR,
      creatorId: CREATOR,
      candidateIds: [FRIEND],
    });

    expect(allowed).toBe(true);
    expect(viewerAndFriendIds).toHaveBeenCalledWith(CREATOR);
  });

  it('allows the creator to add several friends at once', async () => {
    const allowed = await canAddPlayersDirectly({
      requesterId: CREATOR,
      creatorId: CREATOR,
      candidateIds: [FRIEND, SECOND_FRIEND],
    });

    expect(allowed).toBe(true);
  });

  it('refuses a creator who adds a non-friend', async () => {
    const allowed = await canAddPlayersDirectly({
      requesterId: CREATOR,
      creatorId: CREATOR,
      candidateIds: [STRANGER],
    });

    expect(allowed).toBe(false);
  });

  it('refuses the whole request when one candidate is a non-friend', async () => {
    const allowed = await canAddPlayersDirectly({
      requesterId: CREATOR,
      creatorId: CREATOR,
      candidateIds: [FRIEND, STRANGER],
    });

    expect(allowed).toBe(false);
  });

  it('refuses a non-creator even when the player is their friend', async () => {
    const allowed = await canAddPlayersDirectly({
      requesterId: FRIEND,
      creatorId: CREATOR,
      candidateIds: [SECOND_FRIEND],
    });

    expect(allowed).toBe(false);
    expect(viewerAndFriendIds).not.toHaveBeenCalled();
  });
});
