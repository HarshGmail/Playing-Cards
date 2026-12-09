import { ObjectId } from 'mongodb';
import type { ShowdownTable } from '@/lib/domain/onlineShowdown';
import { getLiveGames, getMatches, getOnlineShowdownGames } from '@/lib/db/collections';
import { liveGameKeyFor } from '@/lib/games/playMode';
import { saveRoundHistory } from '@/lib/matches/onlineShowdownHistory';
import { MatchServiceError } from '@/lib/matches/service';
import { isLiveGameKey, type LiveGameKey } from './gameKeys';
import { leastCountEngine } from './leastCount/engine';
import { leastShowdownEngine } from './leastShowdown/engine';
import { unoClassicEngine } from './uno/classic/engine';
import { unoNoMercyEngine } from './uno/noMercy/engine';
import { liarsEngine } from './uno/liars/engine';
import { unoFlipEngine } from './uno/flip/engine';
import type { LiveGameStore, LiveRoundEnded } from './service';

const leastShowdownStore: LiveGameStore = {
  engine: leastShowdownEngine,
  collection: getOnlineShowdownGames,
  onRoundEnded: ({ matchId, table, outcome, now }: LiveRoundEnded) =>
    saveRoundHistory({
      matchId,
      dealNumber: (table as ShowdownTable).dealNumber,
      table: table as ShowdownTable,
      outcome: outcome === 'ended' ? 'show' : 'cancelled',
      now,
    }),
};

export const LEAST_SHOWDOWN_LIVE_STORE = leastShowdownStore;

const leastCountStore: LiveGameStore = {
  engine: leastCountEngine,
  collection: getLiveGames,
};

const unoStore: LiveGameStore = {
  engine: unoClassicEngine,
  collection: getLiveGames,
};

const unoNoMercyStore: LiveGameStore = {
  engine: unoNoMercyEngine,
  collection: getLiveGames,
};

const liarsStore: LiveGameStore = {
  engine: liarsEngine,
  collection: getLiveGames,
};

const unoFlipStore: LiveGameStore = {
  engine: unoFlipEngine,
  collection: getLiveGames,
};

const SERVER_LIVE_GAMES: Record<LiveGameKey, LiveGameStore> = {
  'least-showdown': leastShowdownStore,
  'least-count': leastCountStore,
  uno: unoStore,
  'uno-no-mercy': unoNoMercyStore,
  'liar-s-uno': liarsStore,
  'uno-flip': unoFlipStore,
};

export function liveStoreFor(key: string | null | undefined): LiveGameStore | null {
  return isLiveGameKey(key) ? SERVER_LIVE_GAMES[key] : null;
}

export async function liveStoreForMatch(matchId: string): Promise<LiveGameStore> {
  if (!ObjectId.isValid(matchId)) throw new MatchServiceError(404, 'NOT_FOUND', 'Not found');
  const matches = await getMatches();
  const match = await matches.findOne(
    { _id: new ObjectId(matchId), deletedAt: null },
    { projection: { gameType: 1, gameLabel: 1 } }
  );
  if (!match) throw new MatchServiceError(404, 'NOT_FOUND', 'Not found');
  const store = liveStoreFor(liveGameKeyFor(match.gameType, match.gameLabel));
  if (!store) throw new MatchServiceError(409, 'NOT_ONLINE', 'This match is not played online.');
  return store;
}
