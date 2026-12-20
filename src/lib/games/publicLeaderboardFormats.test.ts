import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PUBLIC_LEADERBOARD_GAME,
  publicLeaderboardGameKeyFrom,
  publicLeaderboardPrefetchGameKeys,
  publicRatedFormats,
} from './publicLeaderboardFormats';

describe('publicRatedFormats', () => {
  it('lists Least Count first, then every named variant, in catalog order', () => {
    expect(publicRatedFormats().map((format) => format.label)).toEqual([
      'Least Count',
      'Least Showdown',
      'UNO',
      "Liar's UNO",
      'UNO No Mercy',
      'UNO Flip',
    ]);
  });

  it('uses the rating ladder keys for each format', () => {
    expect(publicRatedFormats().map((format) => format.key)).toEqual([
      'least-count',
      'least-showdown',
      'uno',
      'liar-s-uno',
      'uno-no-mercy',
      'uno-flip',
    ]);
  });
});

describe('publicLeaderboardGameKeyFrom', () => {
  it('defaults to least-count when no game is requested', () => {
    expect(DEFAULT_PUBLIC_LEADERBOARD_GAME).toBe('least-count');
    expect(publicLeaderboardGameKeyFrom(null)).toBe('least-count');
  });

  it('accepts every rated format key', () => {
    for (const format of publicRatedFormats()) {
      expect(publicLeaderboardGameKeyFrom(format.key)).toBe(format.key);
    }
  });

  it('refuses keys outside the rated formats', () => {
    expect(publicLeaderboardGameKeyFrom('other')).toBeNull();
    expect(publicLeaderboardGameKeyFrom('_all')).toBeNull();
    expect(publicLeaderboardGameKeyFrom('')).toBeNull();
  });
});

describe('publicLeaderboardPrefetchGameKeys', () => {
  it('lists every rated format once with the default format first', () => {
    const keys = publicLeaderboardPrefetchGameKeys();
    expect(keys[0]).toBe(DEFAULT_PUBLIC_LEADERBOARD_GAME);
    expect([...keys].sort()).toEqual(publicRatedFormats().map((format) => format.key).sort());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
