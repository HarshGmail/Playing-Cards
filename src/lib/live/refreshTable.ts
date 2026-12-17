import { ObjectId } from 'mongodb';
import { getMatches } from '@/lib/db/collections';
import { isOnlinePlay, liveGameKeyFor } from '@/lib/games/playMode';
import { liveStoreFor } from './registry';
import { bumpLiveGameVersion } from './service';

export async function refreshLiveTableVersion(matchId: string): Promise<void> {
  if (!ObjectId.isValid(matchId)) return;
  const matches = await getMatches();
  const match = await matches.findOne({ _id: new ObjectId(matchId), deletedAt: null });
  if (!match || !isOnlinePlay(match)) return;
  const store = liveStoreFor(liveGameKeyFor(match.gameType, match.gameLabel));
  if (store) await bumpLiveGameVersion(store, matchId);
}
