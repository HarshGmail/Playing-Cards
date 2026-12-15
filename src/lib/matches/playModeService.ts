import { ObjectId } from 'mongodb';
import { getMatches, type Match } from '@/lib/db/collections';
import { isLiveRoundInProgress, playModeSwitchRefusal } from '@/lib/domain/playModeSwitch';
import {
  deckCountOf,
  isOnlinePlay,
  liveGameKeyFor,
  supportsOnlinePlay,
  type PlayMode,
} from '@/lib/games/playMode';
import { loadDoc } from '@/lib/live/service';
import { liveStoreFor } from '@/lib/live/registry';
import { MatchServiceError } from '@/lib/matches/service';

export interface SetPlayModeInput {
  matchId: string;
  userId: string;
  playMode: PlayMode;
}

export interface PlayModeChange {
  matchId: string;
  playMode: PlayMode;
  version: number;
}

const NOT_FOUND = () => new MatchServiceError(404, 'NOT_FOUND', 'Not found');

async function findMatch(matchId: string): Promise<Match> {
  if (!ObjectId.isValid(matchId)) throw NOT_FOUND();
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match) throw NOT_FOUND();
  return match;
}

async function liveRoundInProgress(
  match: Match,
  matchId: string,
  target: PlayMode,
  currentlyOnline: boolean
): Promise<boolean> {
  if (!currentlyOnline || target !== 'track') return false;
  const store = liveStoreFor(liveGameKeyFor(match.gameType, match.gameLabel));
  if (!store) return false;
  return isLiveRoundInProgress(await loadDoc(store, matchId));
}

export async function setMatchPlayMode({
  matchId,
  userId,
  playMode,
}: SetPlayModeInput): Promise<PlayModeChange> {
  const match = await findMatch(matchId);
  const currentlyOnline = isOnlinePlay(match);
  const refusal = playModeSwitchRefusal({
    isCreator: match.creatorId === userId,
    matchActive: match.status === 'active',
    gameSupportsOnline: supportsOnlinePlay(match.gameType, match.gameLabel),
    currentlyOnline,
    target: playMode,
    liveRoundInProgress: await liveRoundInProgress(match, matchId, playMode, currentlyOnline),
  });
  if (refusal) throw new MatchServiceError(refusal.status, refusal.code, refusal.message);

  const matches = await getMatches();
  await matches.updateOne(
    { _id: match._id },
    {
      $set: {
        playMode,
        ...(playMode === 'online' ? { deckCount: deckCountOf(match) } : {}),
      },
      $inc: { version: 1 },
    }
  );

  return { matchId, playMode, version: match.version + 1 };
}
