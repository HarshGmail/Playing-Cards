import { ObjectId } from 'mongodb';
import { getMatches, getUsers } from '@/lib/db/collections';
import { invitePlayersToMatch, type InvitedPlayer } from '@/lib/domain/matchInvites';
import { decideDirectAdd } from '@/lib/domain/rosterEntry';
import { MatchServiceError, type MatchPlayer } from './service';

const NOT_FOUND = () => new MatchServiceError(404, 'NOT_FOUND', 'Not found');
const FORBIDDEN = () => new MatchServiceError(403, 'FORBIDDEN', 'Forbidden');

export interface InviteFriendInput {
  matchId: string;
  creatorId: string;
  friend: MatchPlayer;
}

export async function inviteFriendToMatch({
  matchId,
  creatorId,
  friend,
}: InviteFriendInput): Promise<InvitedPlayer | null> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match) throw NOT_FOUND();
  if (match.creatorId !== creatorId) throw FORBIDDEN();

  const decision = decideDirectAdd(match, friend.userId);
  if (decision === 'match-ended') throw new MatchServiceError(409, 'MATCH_ENDED', 'Match has ended');
  if (decision === 'already-in-match') {
    throw new MatchServiceError(409, 'ALREADY_IN_MATCH', 'Player already in match');
  }

  const users = await getUsers();
  const creator = await users.findOne({ _id: new ObjectId(creatorId) }, { projection: { name: 1 } });
  const invited = await invitePlayersToMatch({
    matchId,
    matchName: match.name,
    invitedBy: creatorId,
    invitedByName: creator?.name ?? '',
    userIds: [friend.userId],
  });
  return invited[0] ?? null;
}
