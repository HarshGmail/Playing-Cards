import { unstable_cache } from 'next/cache';
import { PRIMARY_RATING_GAME } from '@/lib/games/catalog';
import {
  PUBLIC_LEADERBOARD_LIMIT,
  PUBLIC_LEADERBOARD_REVALIDATE_SECONDS,
  publicRankedRows,
  type PublicLeaderboardRow,
} from '@/lib/domain/publicLeaderboard';
import { leaderboardFor } from './leaderboardQuery';

const PUBLIC_VIEWER_ID = '';

export async function loadPublicLeaderboard(): Promise<PublicLeaderboardRow[]> {
  const result = await leaderboardFor({
    scope: 'global',
    viewerId: PUBLIC_VIEWER_ID,
    metric: 'rating',
    gameKey: PRIMARY_RATING_GAME.key,
    limit: PUBLIC_LEADERBOARD_LIMIT,
  });
  return publicRankedRows(result.rows);
}

export const loadCachedPublicLeaderboard = unstable_cache(
  loadPublicLeaderboard,
  ['public-leaderboard'],
  { revalidate: PUBLIC_LEADERBOARD_REVALIDATE_SECONDS }
);
