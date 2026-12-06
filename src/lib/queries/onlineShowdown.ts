import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { OnlineActionInput } from '@/lib/schemas/onlineShowdown';
import type { OnlineShowdownView } from '@/types';
import { matchKeys } from './keys';

export const ONLINE_POLL_INTERVAL_MS = 1_000;

export type OnlineShowdownAction = OnlineActionInput;

type OnlinePollResponse =
  { unchanged: true; version: number } | { unchanged: false; game: OnlineShowdownView };

interface OnlineActionResponse {
  game: OnlineShowdownView;
}

function onlineUrl(matchId: string): string {
  return `/api/matches/${matchId}/online`;
}

export function useOnlineGameQuery(matchId: string, live: boolean) {
  const queryClient = useQueryClient();
  const key = matchKeys.online(matchId);
  const acting = useIsMutating({ mutationKey: matchKeys.onlineAction(matchId) }) > 0;

  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const cached = queryClient.getQueryData<OnlineShowdownView>(key);
      const url = cached ? `${onlineUrl(matchId)}?v=${cached.version}` : onlineUrl(matchId);
      const result = await apiFetch<OnlinePollResponse>(url);
      const latest = queryClient.getQueryData<OnlineShowdownView>(key) ?? null;
      if (result.unchanged) return latest;
      return latest && latest.version > result.game.version ? latest : result.game;
    },
    refetchInterval: live && !acting ? ONLINE_POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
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
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: key, exact: true });
    },
  });
}
