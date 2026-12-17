import { isLeastShowdown, type GameType } from '@/lib/games/catalog';
import { isOnlinePlay, type PlayMode } from '@/lib/games/playMode';

export const SPECTATORS_SEE_HANDS_LABEL = 'Spectators can see every hand.';

export interface SpectatorSettingsGame {
  gameType?: GameType;
  gameLabel?: string | null;
  playMode?: PlayMode | null;
}

export function isOnlineLeastShowdown(game: SpectatorSettingsGame): boolean {
  return isLeastShowdown(game.gameType, game.gameLabel) && isOnlinePlay(game);
}

export function showsSpectatorsSeeHandsToggle(
  game: SpectatorSettingsGame & { isCreator: boolean }
): boolean {
  return game.isCreator && isOnlineLeastShowdown(game);
}

export function showsSpectatorsSeeHandsBadge(
  game: SpectatorSettingsGame & { spectatorsSeeHands?: boolean }
): boolean {
  return game.spectatorsSeeHands === true && isOnlineLeastShowdown(game);
}
