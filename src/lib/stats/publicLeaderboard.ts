import { unstable_cache } from 'next/cache';
import {
  PUBLIC_LEADERBOARD_LIMIT,
  PUBLIC_LEADERBOARD_REVALIDATE_SECONDS,
  publicRankedRows,
  type PublicLeaderboardRow,
} from '@/lib/domain/publicLeaderboard';
import { leaderboardFor } from './leaderboardQuery';

const PUBLIC_VIEWER_ID = '';

export async function loadPublicLeaderboard(gameKey: string): Promise<PublicLeaderboardRow[]> {
  const result = await leaderboardFor({
    scope: 'global',
    viewerId: PUBLIC_VIEWER_ID,
    metric: 'rating',
    gameKey,
    limit: PUBLIC_LEADERBOARD_LIMIT,
  });
  return publicRankedRows(result.rows);
}

export function loadCachedPublicLeaderboard(gameKey: string): Promise<PublicLeaderboardRow[]> {
  return unstable_cache(() => loadPublicLeaderboard(gameKey), ['public-leaderboard', gameKey], {
    revalidate: PUBLIC_LEADERBOARD_REVALIDATE_SECONDS,
  })();
}
