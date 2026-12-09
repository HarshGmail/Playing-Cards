import type { LiveActionInput } from '@/lib/schemas/live';
import type { LiveGameView } from './engine';
import {
  cancelLiveRound,
  dealLiveRound,
  dismissCoachStep,
  endLiveDemo,
  playLiveMove,
  skipLiveDemo,
  startLiveDemo,
  type LiveGameStore,
  type LiveRequest,
} from './service';

export function runLiveAction(
  store: LiveGameStore,
  matchId: string,
  userId: string,
  input: LiveActionInput
): Promise<LiveGameView<unknown>> {
  const request: LiveRequest = { matchId, userId, expectedVersion: input.version };
  switch (input.action) {
    case 'deal':
      return dealLiveRound(store, request);
    case 'cancel':
      return cancelLiveRound(store, request);
    case 'start-demo':
      return startLiveDemo(store, request);
    case 'skip-demo':
      return skipLiveDemo(store, request);
    case 'end-demo':
      return endLiveDemo(store, request);
    case 'dismiss-coach':
      return dismissCoachStep(store, { ...request, stepId: input.stepId });
    case 'play':
      return playLiveMove(store, { ...request, move: input.move });
  }
}
