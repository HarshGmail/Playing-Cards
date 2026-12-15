import { describe, expect, it } from 'vitest';
import type { ShowdownRevealInsight } from './onlineShowdown';
import { roundVerdict } from './roundVerdict';
import { luckLine, roundVerdictLine } from './roundVerdictCopy';

const NAMES = ['Ann', 'Ben', 'Cy'];
const nameOfSeat = (seat: number) => NAMES[seat];

function insightFor({
  winPct,
  winnerSeat,
  totals,
}: {
  winPct: number[];
  winnerSeat: number;
  totals: number[];
}): ShowdownRevealInsight {
  const seats = winPct.map((chance, seat) => ({
    seat,
    playerId: `p${seat}`,
    winPct: chance,
    expectedTotal: 0,
  }));
  return {
    winChancePct: winPct,
    luck: seats.map((seat) => ({
      seat: seat.seat,
      freeMatchesReceived: 0,
      forcedDraws: 0,
      freeMatchesMissed: 0,
    })),
    verdict: roundVerdict({ seats, winnerSeat, totalsAtShow: totals }),
  };
}

describe('roundVerdictLine', () => {
  it('returns null when the reveal has no insight', () => {
    expect(roundVerdictLine({ insight: undefined, viewerSeat: 0, nameOfSeat })).toBeNull();
    expect(roundVerdictLine({ insight: null, viewerSeat: 0, nameOfSeat })).toBeNull();
  });

  it('returns null when the insight has no verdict', () => {
    const insight: ShowdownRevealInsight = { winChancePct: [50, 50], luck: [], verdict: null };
    expect(roundVerdictLine({ insight, viewerSeat: 0, nameOfSeat })).toBeNull();
  });

  it('words a clutch win for the winner', () => {
    const insight = insightFor({ winPct: [10, 40, 50], winnerSeat: 0, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 0, nameOfSeat })).toBe(
      'What a clutch! You had the lowest chance (10%) and won.'
    );
  });

  it('names the winner of a clutch win for other players', () => {
    const insight = insightFor({ winPct: [10, 40, 50], winnerSeat: 0, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 1, nameOfSeat })).toBe(
      'What a clutch! Ann had the lowest chance (10%) and won.'
    );
  });

  it('words an against-the-odds win for the winner and names the favourite', () => {
    const insight = insightFor({ winPct: [73.2, 25.3, 1.5], winnerSeat: 1, totals: [20, 5, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 1, nameOfSeat })).toBe(
      'Hard game: you won, but Ann was the favourite at 73.2%.'
    );
  });

  it('names the winner and the favourite of an against-the-odds win for other players', () => {
    const insight = insightFor({ winPct: [73.2, 25.3, 1.5], winnerSeat: 1, totals: [20, 5, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 2, nameOfSeat })).toBe(
      'Hard game: Ben won, but Ann was the favourite at 73.2%.'
    );
  });

  it('addresses the viewer when they were the favourite who lost', () => {
    const insight = insightFor({ winPct: [73.2, 25.3, 1.5], winnerSeat: 1, totals: [20, 5, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 0, nameOfSeat })).toBe(
      'Hard game: Ben won, but you were the favourite at 73.2%.'
    );
  });

  it('does not call a long-shot win expected', () => {
    const insight = insightFor({ winPct: [73.2, 25.3, 1.5], winnerSeat: 1, totals: [20, 5, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 1, nameOfSeat })).not.toContain('The odds went');
  });

  it('tells the player with the lowest total that the round went elsewhere', () => {
    const insight = insightFor({ winPct: [40, 30, 30], winnerSeat: 1, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 0, nameOfSeat })).toBe(
      'You had the lowest total but the round went to someone else.'
    );
  });

  it('names the lowest-total player for other viewers', () => {
    const insight = insightFor({ winPct: [40, 30, 30], winnerSeat: 1, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 2, nameOfSeat })).toBe(
      'Ann had the lowest total but the round went to someone else.'
    );
  });

  it('calls an expected win calmly for the winner', () => {
    const insight = insightFor({ winPct: [40, 30, 30], winnerSeat: 0, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 0, nameOfSeat })).toBe(
      'The odds went your way.'
    );
  });

  it('calls an expected win calmly for other players', () => {
    const insight = insightFor({ winPct: [40, 30, 30], winnerSeat: 0, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: 1, nameOfSeat })).toBe(
      "The odds went Ann's way."
    );
  });

  it('gives the same line to a viewer who is not seated', () => {
    const insight = insightFor({ winPct: [40, 30, 30], winnerSeat: 0, totals: [5, 20, 30] });
    expect(roundVerdictLine({ insight, viewerSeat: null, nameOfSeat })).toBe(
      "The odds went Ann's way."
    );
  });
});

describe('luckLine', () => {
  it('lists free matches received, missed and forced draws', () => {
    expect(luckLine({ freeMatchesReceived: 2, freeMatchesMissed: 1, forcedDraws: 0 })).toBe(
      'Free matches received 2, missed 1 · Forced draws 0'
    );
  });
});
