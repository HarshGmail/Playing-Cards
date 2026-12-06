import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FriendMatchCard, GameType, MatchSummary, PlayMode } from '@/types';
import { apiFetch } from '@/lib/api/fetcher';
import { gameKeys, matchKeys } from './keys';

interface MatchesResponse {
  matches: MatchSummary[];
}

interface CreateMatchRequest {
  name: string;
  creatorRole: 'score-only' | 'score-and-play';
  rankPreference: 'highest-first' | 'lowest-first';
  gameType: GameType;
  /** Only meaningful when gameType is 'other'; the API drops it otherwise. */
  gameLabel?: string;
  tiebreakers: string[];
  players: string[];
  spectatorIds?: string[];
  targetRounds?: number | null;
  addDirectly?: boolean;
  playMode?: PlayMode;
  deckCount?: number;
}

interface CreateMatchResponse {
  id: string;
  name: string;
  creatorId: string;
  status: string;
  /** Players sent an invite. They are not on the roster until they accept. */
  invitedCount: number;
  addedDirectlyCount: number;
}

const HOME_FEED_POLL_INTERVAL_MS = 30_000;

export function useLiveMatchesQuery() {
  return useQuery({
    queryKey: matchKeys.live(),
    queryFn: () =>
      apiFetch<MatchesResponse>('/api/matches?status=active').then((data) => data.matches),
    refetchInterval: HOME_FEED_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useFriendsMatchesQuery() {
  return useQuery({
    queryKey: matchKeys.friendsFeed(),
    queryFn: () =>
      apiFetch<{ matches: FriendMatchCard[] }>('/api/matches/feed').then((data) => data.matches),
    refetchInterval: HOME_FEED_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useMatchesQuery() {
  return useQuery({
    queryKey: matchKeys.list(),
    queryFn: () =>
      apiFetch<MatchesResponse>('/api/matches').then((data) => data.matches),
  });
}

export function useCreateMatchMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateMatchRequest) =>
      apiFetch<CreateMatchResponse>('/api/matches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: matchKeys.list() });
      queryClient.invalidateQueries({ queryKey: gameKeys.played() });
    },
  });
}
