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
  it('is favourite-won when the winner was a favourite and held the lowest total', () => {
    const verdict = roundVerdict({
      seats: oddsFor([50, 50]),
      winnerSeat: 0,
      totalsAtShow: [10, 20],
    });
    expect(verdict).toMatchObject({
      kind: 'favourite-won',
      winnerChancePct: 50,
      fairSharePct: 50,
      favouriteSeat: 0,
      favouritePct: 50,
      winnerHadLowestChance: false,
      lowestTotalSeat: 0,
      winnerHadLowestTotal: true,
    });
  });

  it('is against-the-odds naming the favourite when the winner was a long shot', () => {
    const verdict = roundVerdict({
      seats: oddsFor([73.2, 25.3, 1.5]),
      winnerSeat: 1,
      totalsAtShow: [12, 5, 20],
    });
    expect(verdict).toMatchObject({
      kind: 'against-the-odds',
      winnerChancePct: 25.3,
      lowestChancePct: 1.5,
      favouriteSeat: 0,
      favouritePct: 73.2,
      winnerHadLowestChance: false,
      winnerHadLowestTotal: true,
    });
  });

  it('is against-the-odds for a middle chance above fair share when someone else was the favourite', () => {
    const verdict = roundVerdict({
      seats: oddsFor([25, 40, 35]),
      winnerSeat: 2,
      totalsAtShow: [9, 12, 5],
    });
    expect(verdict).toMatchObject({
      kind: 'against-the-odds',
      favouriteSeat: 1,
      favouritePct: 40,
    });
  });

  it('is against-the-odds for a tied-lowest winner who was not the favourite', () => {
    const verdict = roundVerdict({
      seats: oddsFor([10, 10, 80]),
      winnerSeat: 0,
      totalsAtShow: [5, 9, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'against-the-odds',
      favouriteSeat: 2,
      favouritePct: 80,
      winnerHadLowestChance: false,
    });
  });

  it('is favourite-won when the favourite won', () => {
    const verdict = roundVerdict({
      seats: oddsFor([73.2, 25.3, 1.5]),
      winnerSeat: 0,
      totalsAtShow: [5, 12, 20],
    });
    expect(verdict).toMatchObject({
      kind: 'favourite-won',
      winnerChancePct: 73.2,
      favouriteSeat: 0,
      favouritePct: 73.2,
    });
  });

  it('is clutch when the winner had the lowest chance and won', () => {
    const verdict = roundVerdict({
      seats: oddsFor([73.2, 25.3, 1.5]),
      winnerSeat: 2,
      totalsAtShow: [5, 9, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'clutch',
      winnerChancePct: 1.5,
      winnerHadLowestChance: true,
    });
  });

  it('is favourite-won for every seat tied for the highest chance', () => {
    const tiedFavourites = oddsFor([40, 40, 20]);
    expect(
      roundVerdict({ seats: tiedFavourites, winnerSeat: 0, totalsAtShow: [5, 9, 12] })
    ).toMatchObject({ kind: 'favourite-won', favouriteSeat: 0, favouritePct: 40 });
    expect(
      roundVerdict({ seats: tiedFavourites, winnerSeat: 1, totalsAtShow: [9, 5, 12] })
    ).toMatchObject({ kind: 'favourite-won', favouriteSeat: 0, favouritePct: 40 });
  });

  it('is favourite-won for a highest chance that rounds below fair share', () => {
    const verdict = roundVerdict({
      seats: oddsFor([30, 33.3, 33.3]),
      winnerSeat: 1,
      totalsAtShow: [9, 5, 12],
    });
    expect(verdict).toMatchObject({
      kind: 'favourite-won',
      fairSharePct: 100 / 3,
      winnerChancePct: 33.3,
      favouriteSeat: 1,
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
