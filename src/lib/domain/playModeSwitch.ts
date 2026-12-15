import type { PlayMode } from '@/lib/games/playMode';

export interface PlayModeSwitch {
  isCreator: boolean;
  matchActive: boolean;
  gameSupportsOnline: boolean;
  currentlyOnline: boolean;
  target: PlayMode;
  liveRoundInProgress: boolean;
}

export interface PlayModeRefusal {
  status: number;
  code: string;
  message: string;
}

export interface LiveTableState {
  table: unknown;
  roundRecorded: boolean;
}

const FORBIDDEN_REFUSAL: PlayModeRefusal = { status: 403, code: 'FORBIDDEN', message: 'Forbidden' };
const MATCH_ENDED_REFUSAL: PlayModeRefusal = {
  status: 409,
  code: 'MATCH_ENDED',
  message: 'This match has ended, so its play mode cannot change.',
};
const GAME_NOT_ONLINE_REFUSAL: PlayModeRefusal = {
  status: 409,
  code: 'GAME_NOT_ONLINE',
  message: 'This game cannot be played online.',
};
const ROUND_IN_PROGRESS_REFUSAL: PlayModeRefusal = {
  status: 409,
  code: 'ROUND_IN_PROGRESS',
  message: 'Cancel the live round in progress before switching to score only.',
};

export function isLiveRoundInProgress(state: LiveTableState | null): boolean {
  return state !== null && state.table !== null && state.table !== undefined && !state.roundRecorded;
}

export function playModeSwitchRefusal(switchRequest: PlayModeSwitch): PlayModeRefusal | null {
  if (!switchRequest.isCreator) return FORBIDDEN_REFUSAL;
  if (!switchRequest.matchActive) return MATCH_ENDED_REFUSAL;
  if (switchRequest.target === 'online' && !switchRequest.gameSupportsOnline) {
    return GAME_NOT_ONLINE_REFUSAL;
  }
  const goingOffline = switchRequest.target === 'track' && switchRequest.currentlyOnline;
  if (goingOffline && switchRequest.liveRoundInProgress) return ROUND_IN_PROGRESS_REFUSAL;
  return null;
}
