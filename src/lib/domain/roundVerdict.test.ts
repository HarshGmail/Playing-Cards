import { describe, expect, it } from 'vitest';
import { roundVerdict } from './roundVerdict';
import type { SeatOdds } from './roundOdds';

function oddsFor(winPcts: number[]): SeatOdds[] {
  return winPcts.map((winPct, seat) => ({
    seat,
    playerId: `player-${seat}`,
    winPct,
    expectedTotal: 0,
  }));
}

describe('roundVerdict', () => {
  it('is expected when the winner was a favourite and held the lowest total', () => {
    const verdict = roundVerdict({
      seats: oddsFor([50, 50]),
      winnerSeat: 0,
      totalsAtShow: [10, 20],
    });
    expect(verdict).toMatchObject({
      kind: 'expected',
      winnerChancePct: 50,
      fairSharePct: 50,
      winnerHadLowestChance: false,
      lowestTotalSeat: 0,
      winnerHadLowestTotal: true,
    });
  });

  it('is against-the-odds when the winner was below fair share but not the lowest chance', () => {
    const verdict = roundVerdict({
      seats: oddsFor([20, 30, 50]),
      winnerSeat: 1,
      totalsAtShow: [9, 5, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'against-the-odds',
      winnerChancePct: 30,
      lowestChancePct: 20,
      winnerHadLowestChance: false,
      winnerHadLowestTotal: true,
    });
  });

  it('is clutch when the winner had the lowest chance and won', () => {
    const verdict = roundVerdict({
      seats: oddsFor([10, 50, 40]),
      winnerSeat: 0,
      totalsAtShow: [5, 9, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'clutch',
      winnerChancePct: 10,
      winnerHadLowestChance: true,
    });
  });

  it('is lowest-but-lost when the seat with the lowest total at Show was not the winner', () => {
    const verdict = roundVerdict({
      seats: oddsFor([50, 30, 20]),
      winnerSeat: 1,
      totalsAtShow: [4, 9, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'lowest-but-lost',
      lowestTotalSeat: 0,
      winnerHadLowestTotal: false,
    });
  });
});
