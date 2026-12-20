import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { PublicLeaderboardRow } from '@/lib/domain/publicLeaderboard';
import { DEFAULT_PUBLIC_LEADERBOARD_GAME } from '@/lib/games/publicLeaderboardFormats';
import { publicLeaderboardKeys } from './keys';

const PUBLIC_LEADERBOARD_STALE_TIME_MS = 60_000;

interface PublicLeaderboardResponse {
  rows: PublicLeaderboardRow[];
}

export function usePublicLeaderboardQuery(gameKey: string, initialRows: PublicLeaderboardRow[]) {
  return useQuery({
    queryKey: publicLeaderboardKeys.game(gameKey),
    queryFn: async () => {
      const response = await apiFetch<PublicLeaderboardResponse>(
        `/api/leaderboard/public?game=${encodeURIComponent(gameKey)}`
      );
      return response.rows;
    },
    initialData: gameKey === DEFAULT_PUBLIC_LEADERBOARD_GAME ? initialRows : undefined,
    staleTime: PUBLIC_LEADERBOARD_STALE_TIME_MS,
  });
}
