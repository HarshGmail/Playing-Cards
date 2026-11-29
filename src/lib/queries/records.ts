import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type {
  FastestRecordsResponse,
  LeaderboardScope,
  MatchCelebration,
  RecordChanceView,
  RecordSetView,
} from '@/types';
import { recordKeys } from './keys';

const RECORDS_STALE_TIME_MS = 60_000;
const CELEBRATION_POLL_INTERVAL_MS = 5_000;

interface MatchRecordsResponse {
  gameName: string;
  chances: RecordChanceView[];
  recordsSet: RecordSetView[];
}

interface CelebrationsResponse {
  celebrations: MatchCelebration[];
}

const VIEWER_SUBJECT = '';

export function useFastestRecordsQuery(game: string, scope: LeaderboardScope, subjectUsername = VIEWER_SUBJECT) {
  const params = new URLSearchParams({ game, scope });
  if (subjectUsername) params.set('subject', subjectUsername);
  return useQuery({
    queryKey: recordKeys.fastest(game, scope, subjectUsername),
    queryFn: () => apiFetch<FastestRecordsResponse>(`/api/records?${params.toString()}`),
    staleTime: RECORDS_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function useMatchRecordsQuery(matchId: string, roundsPlayed: number, status: 'active' | 'ended') {
  return useQuery({
    queryKey: recordKeys.matchRecords(matchId, roundsPlayed, status),
    queryFn: () => apiFetch<MatchRecordsResponse>(`/api/matches/${matchId}/records`),
    staleTime: RECORDS_STALE_TIME_MS,
    placeholderData: keepPreviousData,
  });
}

export function useMatchCelebrationsQuery(matchId: string) {
  return useQuery({
    queryKey: recordKeys.celebrations(matchId),
    queryFn: () =>
      apiFetch<CelebrationsResponse>(`/api/matches/${matchId}/celebrations`).then((data) => data.celebrations),
    refetchInterval: CELEBRATION_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });
}
