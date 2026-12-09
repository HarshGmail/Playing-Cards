import { DEFAULT_DECK_COUNT, MAX_DECK_COUNT } from '@/lib/cards/showdownCards';
import { isLiveGameKey, liveOptionsFor } from '@/lib/live/gameKeys';
import type { LiveGameOptionKey } from '@/lib/live/engine';
import { ratingGameFor, type GameType } from './catalog';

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

export function liveGameKeyFor(gameType: GameType | undefined, gameLabel?: string | null): string {
  return ratingGameFor(gameType, gameLabel).key;
}

export function supportsOnlinePlay(
  gameType: GameType | undefined,
  gameLabel?: string | null
): boolean {
  return isLiveGameKey(liveGameKeyFor(gameType, gameLabel));
}

export function liveOptionsForGame(
  gameType: GameType | undefined,
  gameLabel?: string | null
): readonly LiveGameOptionKey[] {
  return liveOptionsFor(liveGameKeyFor(gameType, gameLabel));
}

export function isOnlinePlay(match: PlayModeFields): boolean {
  return match.playMode === 'online' && supportsOnlinePlay(match.gameType, match.gameLabel);
}

export function deckCountOf(match: Pick<PlayModeFields, 'deckCount'>): number {
  return match.deckCount ?? DEFAULT_DECK_COUNT;
}
