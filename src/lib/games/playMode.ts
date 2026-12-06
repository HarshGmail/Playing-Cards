import { DEFAULT_DECK_COUNT, MAX_DECK_COUNT } from '@/lib/cards/showdownCards';
import { isLeastShowdown, type GameType } from './catalog';

export type PlayMode = 'track' | 'online';

export const PLAY_MODES: PlayMode[] = ['track', 'online'];

export const DEFAULT_PLAY_MODE: PlayMode = 'track';

export { DEFAULT_DECK_COUNT, MAX_DECK_COUNT };

export interface PlayModeFields {
  gameType?: GameType;
  gameLabel?: string | null;
  playMode?: PlayMode | null;
  deckCount?: number | null;
}

export function supportsOnlinePlay(
  gameType: GameType | undefined,
  gameLabel?: string | null
): boolean {
  return isLeastShowdown(gameType, gameLabel);
}

export function isOnlinePlay(match: PlayModeFields): boolean {
  return match.playMode === 'online' && supportsOnlinePlay(match.gameType, match.gameLabel);
}

export function deckCountOf(match: Pick<PlayModeFields, 'deckCount'>): number {
  return match.deckCount ?? DEFAULT_DECK_COUNT;
}
