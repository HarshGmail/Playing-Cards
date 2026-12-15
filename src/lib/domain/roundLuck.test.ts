import { describe, expect, it } from 'vitest';
import { roundLuckFromReplay } from './roundLuck';
import type { ReplayableRound } from './onlineShowdownHistory';

const JOKER_RANK = 'Q';

function scriptedRound(players: string[], moves: string[], firstOpenCard: string): ReplayableRound {
  return {
    players: players.map((initialHand) => ({ initialHand })),
    moves,
    firstOpenCard,
    jokerRank: JOKER_RANK,
  };
}

describe('roundLuckFromReplay', () => {
  it('counts one free match received and one forced draw in a scripted round', () => {
    const round = scriptedRound(
      ['5C7H2D9C4S6H3D', '5DAH8CJD6CTSKD'],
      ['05Cc4D', '15D-', '07Hc2C!1KH8S', '02Dc9C'],
      '5H'
    );
    const luck = roundLuckFromReplay(round);
    expect(luck.seats).toEqual([
      { seat: 0, freeMatchesReceived: 0, forcedDraws: 1, freeMatchesMissed: 0 },
      { seat: 1, freeMatchesReceived: 1, forcedDraws: 0, freeMatchesMissed: 0 },
    ]);
    expect(luck.totals).toEqual({ freeMatchesReceived: 1, forcedDraws: 1, freeMatchesMissed: 0 });
  });

  it('counts a free match missed when the seat held a matching card and did not put one down', () => {
    const round = scriptedRound(['9C2D3S4H5S6D7C', 'ASADACKDQDJDTD'], ['02Dc9C'], '9H');
    const luck = roundLuckFromReplay(round);
    expect(luck.seats[0]).toEqual({
      seat: 0,
      freeMatchesReceived: 0,
      forcedDraws: 0,
      freeMatchesMissed: 1,
    });
    expect(luck.totals.freeMatchesMissed).toBe(1);
  });

  it('does not count a turn that matched the open card with a put-down', () => {
    const round = scriptedRound(['9C2D3S4H5S6D7C', 'ASADACKDQDJDTD'], ['09Cc2D'], '9H');
    const luck = roundLuckFromReplay(round);
    expect(luck.totals).toEqual({ freeMatchesReceived: 0, forcedDraws: 0, freeMatchesMissed: 0 });
  });
});
