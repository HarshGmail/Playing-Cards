import { NAMED_VARIANTS, PRIMARY_RATING_GAME } from './catalog';

export interface PublicRatedFormat {
  key: string;
  label: string;
}

export const DEFAULT_PUBLIC_LEADERBOARD_GAME = PRIMARY_RATING_GAME.key;

export function publicRatedFormats(): PublicRatedFormat[] {
  return [
    { key: PRIMARY_RATING_GAME.key, label: PRIMARY_RATING_GAME.name },
    ...NAMED_VARIANTS.map((variant) => ({ key: variant.key, label: variant.label })),
  ];
}

export function publicRatedFormatByKey(key: string): PublicRatedFormat | null {
  return publicRatedFormats().find((format) => format.key === key) ?? null;
}

export function publicLeaderboardGameKeyFrom(requested: string | null): string | null {
  const gameKey = requested ?? DEFAULT_PUBLIC_LEADERBOARD_GAME;
  return publicRatedFormatByKey(gameKey) ? gameKey : null;
}

export function publicLeaderboardPrefetchGameKeys(): string[] {
  const otherKeys = publicRatedFormats()
    .map((format) => format.key)
    .filter((key) => key !== DEFAULT_PUBLIC_LEADERBOARD_GAME);
  return [DEFAULT_PUBLIC_LEADERBOARD_GAME, ...otherKeys];
}
