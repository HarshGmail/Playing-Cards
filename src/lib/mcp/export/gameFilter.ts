import { NAMED_VARIANTS, RATING_GAME_KEY_PATTERN } from '@/lib/games/catalog';

export const ALL_GAMES_FILTER = 'all';
export const OTHER_GAMES_FILTER = 'other';

const NAMED_GAME_KEYS: string[] = ['least-count', ...NAMED_VARIANTS.map((variant) => variant.key)];

export function isValidGameFilter(value: string): boolean {
  return value === ALL_GAMES_FILTER || RATING_GAME_KEY_PATTERN.test(value);
}

export function gameKeyMatchesFilter(gameKey: string, filter: string): boolean {
  if (filter === ALL_GAMES_FILTER) return true;
  if (filter === OTHER_GAMES_FILTER) return !NAMED_GAME_KEYS.includes(gameKey);
  return gameKey === filter;
}

export function gameKeyMatchesAny(gameKey: string, filters: readonly string[]): boolean {
  return filters.some((filter) => gameKeyMatchesFilter(gameKey, filter));
}

export function includesAllGames(filters: readonly string[]): boolean {
  return filters.includes(ALL_GAMES_FILTER);
}
