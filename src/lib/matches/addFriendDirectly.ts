import { ObjectId } from 'mongodb';
import { getMatches, getUsers } from '@/lib/db/collections';
import { forceAddPlayerToMatch } from '@/lib/domain/matchInvites';
import { decideDirectAdd } from '@/lib/domain/rosterEntry';
import { canAddPlayersDirectly, NOT_FRIENDS_MESSAGE } from './directAdd';
import { MatchServiceError } from './service';

export interface AddFriendDirectlyInput {
  matchId: string;
  creatorId: string;
  friendId: string;
}

export interface AddedFriend {
  userId: string;
  userName: string;
  joinedAtRound: number;
  version: number;
}

export async function addFriendDirectly({
  matchId,
  creatorId,
  friendId,
}: AddFriendDirectlyInput): Promise<AddedFriend> {
  if (!ObjectId.isValid(matchId)) throw new MatchServiceError(404, 'NOT_FOUND', 'Not found');

  const matchesCol = await getMatches();
  const match = await matchesCol.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match) throw new MatchServiceError(404, 'NOT_FOUND', 'Not found');
  if (match.creatorId !== creatorId) throw new MatchServiceError(403, 'FORBIDDEN', 'Forbidden');

  const mayAdd = await canAddPlayersDirectly({
    requesterId: creatorId,
    creatorId,
    candidateIds: [friendId],
  });
  if (!mayAdd) throw new MatchServiceError(403, 'NOT_FRIENDS', NOT_FRIENDS_MESSAGE);

  const decision = decideDirectAdd(match, friendId);
  if (decision === 'match-ended') throw new MatchServiceError(409, 'CONFLICT', 'Match has ended');
  if (decision === 'already-in-match') {
    throw new MatchServiceError(409, 'CONFLICT', 'Player already in match');
  }

  const usersCol = await getUsers();
  const friend = await usersCol.findOne({ _id: new ObjectId(friendId) });
  if (!friend) throw new MatchServiceError(404, 'USER_NOT_FOUND', 'User not found');
  const creator = await usersCol.findOne({ _id: new ObjectId(creatorId) });

  const added = await forceAddPlayerToMatch({
    matchId,
    match,
    player: { userId: friendId, userName: friend.name },
    addedByName: creator?.name || '',
  });

  return {
    userId: friendId,
    userName: friend.name,
    joinedAtRound: added.joinedAtRound,
    version: added.version,
  };
}
