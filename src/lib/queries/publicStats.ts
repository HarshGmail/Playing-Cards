import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { PublicStats } from '@/lib/domain/publicStats';
import { publicStatsKeys } from './keys';

const PUBLIC_STATS_STALE_TIME_MS = 300_000;

export function usePublicStatsQuery() {
  return useQuery({
    queryKey: publicStatsKeys.summary(),
    queryFn: () => apiFetch<PublicStats>('/api/stats/public'),
    staleTime: PUBLIC_STATS_STALE_TIME_MS,
    retry: false,
  });
}
