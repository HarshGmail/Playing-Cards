import { viewerAndFriendIds } from '@/lib/stats/friends';

export const NOT_FRIENDS_MESSAGE = 'Only friends can be added directly. Invite everyone else.';

export interface DirectAddRequest {
  requesterId: string;
  creatorId: string;
  candidateIds: string[];
}

export async function canAddPlayersDirectly({
  requesterId,
  creatorId,
  candidateIds,
}: DirectAddRequest): Promise<boolean> {
  if (requesterId !== creatorId) return false;
  const friendIds = await viewerAndFriendIds(creatorId);
  return candidateIds.every((candidateId) => friendIds.includes(candidateId));
}
