import type { OnlineTableView, PutDownMove } from '@/lib/domain/onlineShowdown';
import type { LiveGameView } from '@/lib/live/engine';
import { LEAST_SHOWDOWN_LIVE_STORE } from '@/lib/live/registry';
import {
  cancelLiveRound,
  dealLiveRound,
  dismissCoachStep,
  endLiveDemo,
  playLiveMove,
  pollLiveGame,
  skipLiveDemo,
  startLiveDemo,
  type LivePollInput,
  type LiveRequest,
} from '@/lib/live/service';

export { LONG_POLL_TIMEOUT_MS } from '@/lib/live/service';

export type OnlineShowdownGameView = LiveGameView<OnlineTableView>;

export type OnlinePollResult =
  | { unchanged: true; version: number }
  | { unchanged: false; game: OnlineShowdownGameView };

interface TableAction {
  matchId: string;
  userId: string;
  expectedVersion: number;
}

const store = LEAST_SHOWDOWN_LIVE_STORE;

export function pollOnlineGame(input: LivePollInput): Promise<OnlinePollResult> {
  return pollLiveGame(store, input) as Promise<OnlinePollResult>;
}

export function dealOnlineRound(input: TableAction): Promise<OnlineShowdownGameView> {
  return dealLiveRound(store, input) as Promise<OnlineShowdownGameView>;
}

export function playOnlineTurn({
  move,
  ...request
}: TableAction & { move: PutDownMove }): Promise<OnlineShowdownGameView> {
  return playLiveMove(store, {
    ...request,
    move: { type: 'put-down', discard: move.discard, pick: move.pick },
  }) as Promise<OnlineShowdownGameView>;
}

export function showOnline(request: TableAction): Promise<OnlineShowdownGameView> {
  return playLiveMove(store, { ...request, move: { type: 'show' } }) as Promise<OnlineShowdownGameView>;
}

export function cancelOnlineRound(request: TableAction): Promise<OnlineShowdownGameView> {
  return cancelLiveRound(store, request) as Promise<OnlineShowdownGameView>;
}

export function startOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return startLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function skipOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return skipLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function endOnlineDemo(request: LiveRequest): Promise<OnlineShowdownGameView> {
  return endLiveDemo(store, request) as Promise<OnlineShowdownGameView>;
}

export function dismissOnlineCoach(
  request: LiveRequest & { stepId: string }
): Promise<OnlineShowdownGameView> {
  return dismissCoachStep(store, request) as Promise<OnlineShowdownGameView>;
}
