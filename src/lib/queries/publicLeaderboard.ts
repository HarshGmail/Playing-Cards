import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { PublicLeaderboardRow } from '@/lib/domain/publicLeaderboard';
import {
  DEFAULT_PUBLIC_LEADERBOARD_GAME,
  publicLeaderboardPrefetchGameKeys,
} from '@/lib/games/publicLeaderboardFormats';
import { publicLeaderboardKeys } from './keys';

const PUBLIC_LEADERBOARD_STALE_TIME_MS = 5 * 60_000;
export const PUBLIC_LEADERBOARD_PREFETCH_DELAY_MS = 1_500;

interface PublicLeaderboardResponse {
  rows: PublicLeaderboardRow[];
}

export function publicLeaderboardQueryOptions(gameKey: string) {
  return {
    queryKey: publicLeaderboardKeys.game(gameKey),
    queryFn: async () => {
      const response = await apiFetch<PublicLeaderboardResponse>(
        `/api/leaderboard/public?game=${encodeURIComponent(gameKey)}`
      );
      return response.rows;
    },
    staleTime: PUBLIC_LEADERBOARD_STALE_TIME_MS,
  };
}

export function usePublicLeaderboardQuery(gameKey: string, initialRows: PublicLeaderboardRow[]) {
  return useQuery({
    ...publicLeaderboardQueryOptions(gameKey),
    initialData: gameKey === DEFAULT_PUBLIC_LEADERBOARD_GAME ? initialRows : undefined,
  });
}

export function usePrefetchPublicLeaderboards() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const prefetchTimeoutId = window.setTimeout(() => {
      for (const gameKey of publicLeaderboardPrefetchGameKeys()) {
        void queryClient.prefetchQuery(publicLeaderboardQueryOptions(gameKey));
      }
    }, PUBLIC_LEADERBOARD_PREFETCH_DELAY_MS);

    return () => window.clearTimeout(prefetchTimeoutId);
  }, [queryClient]);
}
