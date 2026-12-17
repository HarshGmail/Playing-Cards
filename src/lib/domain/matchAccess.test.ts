import { describe, it, expect } from 'vitest';
import { isDesignatedSpectator, isFriendOfParticipant, isMatchParticipant, isVisibleToViewer } from './matchAccess';

const match = {
  creatorId: 'creator',
  roster: [{ userId: 'player', userName: 'P', joinedAtRound: 1, status: 'active' as const, dnfAfterRound: null, order: 0 }],
  spectators: [{ userId: 'watcher', userName: 'W', }],
};

describe('match access', () => {
  it('tells a designated spectator apart from the creator, a player and a stranger', () => {
    expect(isDesignatedSpectator(match, 'watcher')).toBe(true);
    expect(isDesignatedSpectator(match, 'player')).toBe(false);
    expect(isDesignatedSpectator(match, 'creator')).toBe(false);
    expect(isDesignatedSpectator(match, 'stranger')).toBe(false);
  });

  it('lets the creator, players and spectators in', () => {
    for (const userId of ['creator', 'player', 'watcher']) expect(isMatchParticipant(match, userId)).toBe(true);
    expect(isMatchParticipant(match, 'stranger')).toBe(false);
  });

  it("lets friends of the creator or a player watch, but not friends of a spectator", () => {
    expect(isFriendOfParticipant(match, ['player'])).toBe(true);
    expect(isFriendOfParticipant(match, ['creator'])).toBe(true);
    expect(isFriendOfParticipant(match, ['watcher'])).toBe(false);
    expect(isFriendOfParticipant(match, [])).toBe(false);
  });

  it('shows a match to participants without consulting friends', () => {
    expect(isVisibleToViewer(match, 'player', [])).toBe(true);
    expect(isVisibleToViewer(match, 'watcher', [])).toBe(true);
  });

  it('shows a match to a viewer only through a friend who is a creator or player', () => {
    expect(isVisibleToViewer(match, 'viewer', ['viewer', 'player'])).toBe(true);
    expect(isVisibleToViewer(match, 'viewer', ['viewer', 'watcher'])).toBe(false);
    expect(isVisibleToViewer(match, 'stranger', ['stranger'])).toBe(false);
  });
});
