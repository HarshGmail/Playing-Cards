import { getPlayerStats } from '@/lib/db/collections';
import { ZERO_PLAYER_STATS } from '@/lib/domain/playerStats';
import { ALL_GAMES_KEY, PRIMARY_RATING_GAME } from '@/lib/games/catalog';
import type { LeaderboardMetric, LeaderboardScope } from '@/types';
import {
  buildLeaderboard,
  LeaderboardSource,
  RankableStats,
  rankableStatsFor,
} from './leaderboard';
import { loadIdentities, UNKNOWN_IDENTITY } from './identities';
import { viewerAndFriendIds } from './friends';

const HAS_PLAYED = { gamesPlayed: { $gt: 0 } };

const SOURCE_PROJECTION = {
  _id: 0,
  userId: 1,
  rating: 1,
  sigma: 1,
  matchWins: 1,
  podiums: 1,
  gamesWon: 1,
  gamesPlayed: 1,
  matchesPlayed: 1,
  ratingsByGame: 1,
  'streaks.currentGameStreak': 1,
  'streaks.currentMatchStreak': 1,
} as const;

export interface LeaderboardQuery {
  scope: LeaderboardScope;
  viewerId: string;
  metric: LeaderboardMetric;
  gameKey: string;
  limit: number;
}

function effectiveGameKey(metric: LeaderboardMetric, gameKey: string): string {
  return metric === 'rating' && gameKey === ALL_GAMES_KEY ? PRIMARY_RATING_GAME.key : gameKey;
}

function zeroSource(userId: string): LeaderboardSource {
  return { userId, ...ZERO_PLAYER_STATS, podiums: { ...ZERO_PLAYER_STATS.podiums } };
}

async function loadSources({ scope, viewerId }: LeaderboardQuery): Promise<LeaderboardSource[]> {
  const playerStatsCol = await getPlayerStats();
  if (scope === 'global') {
    return (await playerStatsCol
      .find(HAS_PLAYED, { projection: SOURCE_PROJECTION })
      .toArray()) as unknown as LeaderboardSource[];
  }
  const memberIds = await viewerAndFriendIds(viewerId);
  const docs = (await playerStatsCol
    .find({ userId: { $in: memberIds } }, { projection: SOURCE_PROJECTION })
    .toArray()) as unknown as LeaderboardSource[];
  const docsById = new Map(docs.map((doc) => [doc.userId, doc]));
  return memberIds.map((id) => docsById.get(id) ?? zeroSource(id));
}

export async function leaderboardFor(query: LeaderboardQuery) {
  const gameKey = effectiveGameKey(query.metric, query.gameKey);
  const sources = await loadSources(query);
  const eligible = sources
    .map((source) => rankableStatsFor(source, gameKey))
    .filter((stats): stats is RankableStats => stats !== null);

  const identities = await loadIdentities(eligible.map((stats) => stats.userId));
  const entries = eligible
    .filter((stats) => query.scope === 'global' || identities.has(stats.userId))
    .map((stats) => ({ stats, identity: identities.get(stats.userId) ?? UNKNOWN_IDENTITY }));

  return buildLeaderboard(query.metric, entries, query.viewerId, query.limit);
}
