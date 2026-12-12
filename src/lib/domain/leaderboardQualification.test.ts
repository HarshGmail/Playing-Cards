import { describe, it, expect } from 'vitest';
import {
  MIN_MATCHES_FOR_MATCH_WIN_PERCENT,
  MIN_ROUNDS_FOR_GAME_WIN_PERCENT,
  isRankable,
  needsMoreToRankText,
  shortfallToRank,
} from './leaderboardQualification';

describe('leaderboard qualification minimums', () => {
  it('sets the match and round minimums the docs promise', () => {
    expect(MIN_MATCHES_FOR_MATCH_WIN_PERCENT).toBe(7);
    expect(MIN_ROUNDS_FOR_GAME_WIN_PERCENT).toBe(30);
  });
});

describe('match win % qualification', () => {
  it('ranks a player with exactly the minimum number of matches', () => {
    const atMinimum = { matchesPlayed: MIN_MATCHES_FOR_MATCH_WIN_PERCENT, gamesPlayed: 0 };
    expect(isRankable('winPct', atMinimum)).toBe(true);
    expect(shortfallToRank('winPct', atMinimum)).toBe(0);
  });

  it('keeps a player one match short unranked and says how many more are needed', () => {
    const belowMinimum = { matchesPlayed: MIN_MATCHES_FOR_MATCH_WIN_PERCENT - 1, gamesPlayed: 100 };
    expect(isRankable('winPct', belowMinimum)).toBe(false);
    expect(needsMoreToRankText('winPct', shortfallToRank('winPct', belowMinimum))).toBe(
      'Needs 1 more match to rank'
    );
  });

  it('ignores game count when judging match win %', () => {
    expect(isRankable('winPct', { matchesPlayed: 8, gamesPlayed: 12 })).toBe(true);
  });
});

describe('game win % qualification', () => {
  it('ranks a player with exactly the minimum number of rounds', () => {
    const atMinimum = { matchesPlayed: 0, gamesPlayed: MIN_ROUNDS_FOR_GAME_WIN_PERCENT };
    expect(isRankable('gameWinPct', atMinimum)).toBe(true);
  });

  it('keeps a player above the match minimum unranked on game win % when their rounds are short', () => {
    const playedManyMatches = { matchesPlayed: 8, gamesPlayed: MIN_ROUNDS_FOR_GAME_WIN_PERCENT - 1 };
    expect(isRankable('winPct', playedManyMatches)).toBe(true);
    expect(isRankable('gameWinPct', playedManyMatches)).toBe(false);
    expect(needsMoreToRankText('gameWinPct', shortfallToRank('gameWinPct', playedManyMatches))).toBe(
      'Needs 1 more game to rank'
    );
  });

  it('uses the plural unit when several more games are needed', () => {
    const fewRounds = { matchesPlayed: 9, gamesPlayed: 12 };
    expect(shortfallToRank('gameWinPct', fewRounds)).toBe(MIN_ROUNDS_FOR_GAME_WIN_PERCENT - 12);
    expect(needsMoreToRankText('gameWinPct', shortfallToRank('gameWinPct', fewRounds))).toBe(
      `Needs ${MIN_ROUNDS_FOR_GAME_WIN_PERCENT - 12} more games to rank`
    );
  });
});

describe('count metrics', () => {
  it('never apply a minimum to match wins or game wins or rating', () => {
    const noGames = { matchesPlayed: 0, gamesPlayed: 0 };
    for (const metric of ['rating', 'matchWins', 'gamesWon'] as const) {
      expect(isRankable(metric, noGames)).toBe(true);
      expect(needsMoreToRankText(metric, 0)).toBeNull();
    }
  });
});

describe('needsMoreToRankText', () => {
  it('returns nothing for a ranked player', () => {
    expect(needsMoreToRankText('winPct', 0)).toBeNull();
  });

  it('uses the plural match wording for several matches', () => {
    expect(needsMoreToRankText('winPct', 3)).toBe('Needs 3 more matches to rank');
  });
});
