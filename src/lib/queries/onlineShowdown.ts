import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { OnlineActionInput } from '@/lib/schemas/onlineShowdown';
import type { OnlineRoundHistory, OnlineShowdownView } from '@/types';
import { matchKeys } from './keys';
import { invalidateLiveMatch } from './matchDetail';

export const ONLINE_RELISTEN_DELAY_MS = 150;
export const ONLINE_RETRY_INTERVAL_MS = 1_000;

export type OnlineShowdownAction = OnlineActionInput;

type OnlinePollResponse =
  { unchanged: true; version: number } | { unchanged: false; game: OnlineShowdownView };

interface OnlineActionResponse {
  game: OnlineShowdownView;
}

interface OnlineRoundHistoryResponse {
  rounds: OnlineRoundHistory[];
}

function onlineUrl(matchId: string): string {
  return `/api/matches/${matchId}/online`;
}

function holdsRecordedReveal(game: OnlineShowdownView): boolean {
  return game.phase === 'revealed' && game.roundRecorded;
}

export function useOnlineGameQuery(matchId: string, live: boolean) {
  const queryClient = useQueryClient();
  const key = matchKeys.online(matchId);
  const acting = useIsMutating({ mutationKey: matchKeys.onlineAction(matchId) }) > 0;

  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const cached = queryClient.getQueryData<OnlineShowdownView>(key);
      const url = cached
        ? `${onlineUrl(matchId)}?v=${cached.version}&wait=1`
        : onlineUrl(matchId);
      const result = await apiFetch<OnlinePollResponse>(url, { signal });
      const latest = queryClient.getQueryData<OnlineShowdownView>(key) ?? null;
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

export function useOnlineRoundHistoryQuery(matchId: string, enabled: boolean) {
  return useQuery({
    queryKey: matchKeys.onlineRounds(matchId),
    queryFn: () =>
      apiFetch<OnlineRoundHistoryResponse>(`/api/matches/${matchId}/online/rounds`).then(
        (data) => data.rounds
      ),
    enabled,
  });
}

export function useOnlineActionMutation(matchId: string) {
  const queryClient = useQueryClient();
  const key = matchKeys.online(matchId);

  return useMutation<OnlineShowdownView, Error, OnlineShowdownAction>({
    mutationKey: matchKeys.onlineAction(matchId),
    mutationFn: (action) =>
      apiFetch<OnlineActionResponse>(onlineUrl(matchId), {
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
