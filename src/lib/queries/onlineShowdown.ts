import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/fetcher';
import type { OnlineTableView } from '@/lib/domain/onlineShowdown';
import type { OnlineActionInput } from '@/lib/schemas/onlineShowdown';
import type { OnlineRoundHistory } from '@/types';
import { matchKeys } from './keys';
import {
  liveEndpointFor,
  type LiveEndpoint,
  ONLINE_RELISTEN_DELAY_MS,
  ONLINE_RETRY_INTERVAL_MS,
  useLiveActionMutation,
  useLiveGameQuery,
} from './liveGame';

export { ONLINE_RELISTEN_DELAY_MS, ONLINE_RETRY_INTERVAL_MS };

export type OnlineShowdownAction = OnlineActionInput;

interface OnlineRoundHistoryResponse {
  rounds: OnlineRoundHistory[];
}

export function onlineEndpointFor(matchId: string): LiveEndpoint {
  return {
    ...liveEndpointFor(matchId),
    url: `/api/matches/${matchId}/online`,
    queryKey: matchKeys.online(matchId),
    mutationKey: matchKeys.onlineAction(matchId),
  };
}

export function useOnlineGameQuery(matchId: string, live: boolean) {
  return useLiveGameQuery<OnlineTableView>(matchId, live, onlineEndpointFor(matchId));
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
  return useLiveActionMutation<OnlineTableView, OnlineShowdownAction>(
    matchId,
    onlineEndpointFor(matchId)
  );
}
