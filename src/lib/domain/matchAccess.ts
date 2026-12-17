import type { Match } from '@/lib/db/collections';

export type MatchAccessFields = Pick<Match, 'creatorId' | 'roster' | 'spectators'>;

export function spectatorsSeeHandsOf(match: { spectatorsSeeHands?: boolean }): boolean {
  return match.spectatorsSeeHands === true;
}

export function isDesignatedSpectator(match: Pick<MatchAccessFields, 'spectators'>, userId: string): boolean {
  return (match.spectators ?? []).some((spectator) => spectator.userId === userId);
}

export function isMatchParticipant(match: MatchAccessFields, userId: string): boolean {
  return (
    match.creatorId === userId ||
    match.roster.some((entry) => entry.userId === userId) ||
    isDesignatedSpectator(match, userId)
  );
}

export function isFriendOfParticipant(match: MatchAccessFields, friendIds: string[]): boolean {
  const participants = new Set([match.creatorId, ...match.roster.map((entry) => entry.userId)]);
  return friendIds.some((friendId) => participants.has(friendId));
}

export function isVisibleToViewer(
  match: MatchAccessFields,
  viewerId: string,
  viewerAndFriendIds: string[]
): boolean {
  if (isMatchParticipant(match, viewerId)) return true;
  return isFriendOfParticipant(match, viewerAndFriendIds.filter((id) => id !== viewerId));
}
