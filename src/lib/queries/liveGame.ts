import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { LiveGameView } from '@/lib/live/engine';
import { matchKeys } from './keys';
import { invalidateLiveMatch } from './matchDetail';

export const ONLINE_RELISTEN_DELAY_MS = 150;
export const ONLINE_RETRY_INTERVAL_MS = 1_000;

export interface LiveEndpoint {
  url: string;
  queryKey: readonly unknown[];
  mutationKey: readonly unknown[];
}

export function liveEndpointFor(matchId: string): LiveEndpoint {
  return {
    url: `/api/matches/${matchId}/live`,
    queryKey: matchKeys.liveTable(matchId),
    mutationKey: matchKeys.liveTableAction(matchId),
  };
}

type LivePollResponse<TView> =
  | { unchanged: true; version: number }
  | { unchanged: false; game: LiveGameView<TView> };

interface LiveActionResponse<TView> {
  game: LiveGameView<TView>;
}

function holdsRecordedReveal<TView>(game: LiveGameView<TView>): boolean {
  return game.phase === 'revealed' && game.roundRecorded;
}

export function useLiveGameQuery<TView>(
  matchId: string,
  live: boolean,
  endpoint: LiveEndpoint = liveEndpointFor(matchId)
) {
  const queryClient = useQueryClient();
  const key = endpoint.queryKey;
  const acting = useIsMutating({ mutationKey: endpoint.mutationKey }) > 0;

  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const cached = queryClient.getQueryData<LiveGameView<TView>>(key);
      const url = cached ? `${endpoint.url}?v=${cached.version}&wait=1` : endpoint.url;
      const result = await apiFetch<LivePollResponse<TView>>(url, { signal });
      const latest = queryClient.getQueryData<LiveGameView<TView>>(key) ?? null;
      if (result.unchanged) return latest;
      return latest && latest.version > result.game.version ? latest : result.game;
    },
    refetchInterval: (query) => {
      if (!live || acting) return false;
      return query.state.fetchFailureCount > 0 ? ONLINE_RETRY_INTERVAL_MS : ONLINE_RELISTEN_DELAY_MS;
    },
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}

export function useLiveActionMutation<TView, TAction>(
  matchId: string,
  endpoint: LiveEndpoint = liveEndpointFor(matchId)
) {
  const queryClient = useQueryClient();
  const key = endpoint.queryKey;

  return useMutation<LiveGameView<TView>, Error, TAction>({
    mutationKey: endpoint.mutationKey,
    mutationFn: (action) =>
      apiFetch<LiveActionResponse<TView>>(endpoint.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      }).then((data) => data.game),
    onSuccess: (game) => {
      queryClient.setQueryData(key, game);
      if (holdsRecordedReveal(game)) invalidateLiveMatch(queryClient, matchId);
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}
