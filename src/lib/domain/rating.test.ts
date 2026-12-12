import { describe, it, expect } from 'vitest';
import {
  START_RATING,
  TYPICAL_RATING,
  DISPLAY_SCALE,
  displayRatingOf,
  displayUncertainty,
  replayRatings,
  matchRatingDeltas,
  ratingHistoryFor,
  RatedRound,
  RoundParticipant,
} from './rating';
import { DEFAULT_MU, DEFAULT_SIGMA, updateSkills, Skill, conservativeSkill, BASELINE_SKILL } from './ratingModel';

function participant(playerId: string, rank: number): RoundParticipant {
  return { playerId, rank };
}

function round(
  matchId: string,
  roundNumber: number,
  participants: RoundParticipant[],
  createdAt = '2026-01-01'
): RatedRound {
  return {
    matchId,
    matchCreatedAt: new Date(createdAt),
    round: roundNumber,
    at: new Date(createdAt),
    participants,
  };
}

function freshSkill(): Skill {
  return { mu: DEFAULT_MU, sigma: DEFAULT_SIGMA };
}

function ranked(skills: Skill[]) {
  return skills.map((skill, index) => ({ ...skill, rank: index + 1 }));
}

function established(): Skill {
  return { mu: DEFAULT_MU, sigma: 4 };
}

describe('display scale', () => {
  it('shows a typical established player at the typical rating', () => {
    expect(displayRatingOf({ mu: DEFAULT_MU, sigma: 4 })).toBeCloseTo(TYPICAL_RATING);
  });

  it('starts new players lower because their uncertainty counts against them', () => {
    expect(START_RATING).toBe(Math.round(displayRatingOf(freshSkill())));
    expect(START_RATING).toBeLessThan(TYPICAL_RATING);
  });

  it('maps one unit of conservative skill to DISPLAY_SCALE points', () => {
    const skill = { mu: 30, sigma: 3 };
    expect(displayRatingOf(skill) - displayRatingOf({ mu: 29, sigma: 3 })).toBeCloseTo(DISPLAY_SCALE);
    expect(conservativeSkill(skill)).toBeCloseTo(21);
    expect(displayRatingOf(skill)).toBeCloseTo(TYPICAL_RATING + DISPLAY_SCALE * (21 - BASELINE_SKILL));
  });

  it('gives an uncertainty on the same scale as the rating', () => {
    expect(displayUncertainty(4)).toBe(Math.round(DISPLAY_SCALE * 4));
    expect(displayUncertainty(undefined)).toBe(Math.round(DISPLAY_SCALE * DEFAULT_SIGMA));
  });
});

describe('updateSkills', () => {
  it('moves the winner of a two-player round up and the loser down', () => {
    const [winner, loser] = updateSkills(ranked([freshSkill(), freshSkill()]));
    expect(winner.mu).toBeGreaterThan(DEFAULT_MU);
    expect(loser.mu).toBeLessThan(DEFAULT_MU);
    expect(winner.mu - DEFAULT_MU).toBeCloseTo(DEFAULT_MU - loser.mu);
  });

  it('keeps a six-player round win in the same range as a two-player win at equal ratings', () => {
    const [twoPlayerWinner] = updateSkills(ranked([freshSkill(), freshSkill()]));
    const sixPlayerWinner = updateSkills(ranked(Array.from({ length: 6 }, freshSkill)))[0];
    const twoGain = twoPlayerWinner.mu - DEFAULT_MU;
    const sixGain = sixPlayerWinner.mu - DEFAULT_MU;
    expect(sixGain / twoGain).toBeGreaterThan(0.75);
    expect(sixGain / twoGain).toBeLessThan(1.25);
  });

  it('leaves tied players with equal mu changes and no change for equal ratings', () => {
    const [first, second] = updateSkills([
      { ...freshSkill(), rank: 1 },
      { ...freshSkill(), rank: 1 },
    ]);
    expect(first.mu).toBeCloseTo(DEFAULT_MU);
    expect(second.mu).toBeCloseTo(DEFAULT_MU);
    expect(first.sigma).toBeCloseTo(second.sigma);
  });

  it('shrinks sigma with every round', () => {
    const once = updateSkills(ranked([freshSkill(), freshSkill()]))[0];
    const twice = updateSkills(ranked([once, once]))[0];
    expect(once.sigma).toBeLessThan(DEFAULT_SIGMA);
    expect(twice.sigma).toBeLessThan(once.sigma);
  });

  it('moves a brand new player further than an established one in the same round', () => {
    const [newcomer, veteran] = updateSkills(ranked([freshSkill(), established()]));
    expect(Math.abs(newcomer.mu - DEFAULT_MU)).toBeGreaterThan(Math.abs(veteran.mu - DEFAULT_MU));
  });
});

describe('replayRatings', () => {
  it('moves the winner of each round up and the loser down', () => {
    const states = replayRatings([
      round('m1', 1, [participant('a', 1), participant('b', 2)]),
    ]);
    expect(states.get('a')!.rating).toBeGreaterThan(START_RATING);
    expect(states.get('b')!.rating).toBeLessThan(START_RATING);
  });

  it('counts rounds and matches separately', () => {
    const states = replayRatings([
      round('m1', 1, [participant('a', 1), participant('b', 2)]),
      round('m1', 2, [participant('a', 2), participant('b', 1)]),
      round('m2', 1, [participant('a', 1), participant('b', 2)], '2026-01-02'),
    ]);
    expect(states.get('a')).toMatchObject({ ratedRounds: 3, ratedMatches: 2, lastMatchId: 'm2' });
  });

  it('skips rounds with fewer than two players', () => {
    const states = replayRatings([round('solo', 1, [participant('a', 1)])]);
    expect(states.size).toBe(0);
  });

  it('keeps the conservative display at or below the peak in every round', () => {
    const rounds = [
      round('m1', 1, [participant('a', 1), participant('b', 2), participant('c', 3)]),
      round('m1', 2, [participant('a', 3), participant('b', 1), participant('c', 2)]),
      round('m1', 3, [participant('a', 2), participant('b', 3), participant('c', 1)]),
      round('m2', 1, [participant('b', 1), participant('c', 2)], '2026-01-02'),
      round('m2', 2, [participant('a', 2), participant('b', 1)], '2026-01-02'),
    ];
    const seen: Array<{ rating: number; peak: number }> = [];
    replayRatings(rounds, ({ state }) => seen.push({ rating: state.rating, peak: state.peakRating }));
    for (const { rating, peak } of seen) expect(rating).toBeLessThanOrEqual(peak);
  });

  it('reproduces the same numbers for the same sequence of rounds', () => {
    const rounds = [
      round('m1', 1, [participant('a', 1), participant('b', 2), participant('c', 3)]),
      round('m1', 2, [participant('c', 1), participant('a', 2), participant('b', 3)]),
      round('m2', 1, [participant('b', 1), participant('a', 2)], '2026-01-02'),
    ];
    const first = replayRatings(rounds);
    const second = replayRatings(rounds);
    expect(Array.from(second.entries())).toEqual(Array.from(first.entries()));
  });

  it('gives the same result whatever order the rounds are handed in', () => {
    const rounds = [
      round('m1', 1, [participant('a', 1), participant('b', 2)]),
      round('m1', 2, [participant('a', 2), participant('b', 1)]),
      round('m2', 1, [participant('a', 1), participant('b', 2)], '2026-01-02'),
    ];
    const inOrder = replayRatings(rounds);
    const reversed = replayRatings([...rounds].reverse());
    expect(Array.from(reversed.entries())).toEqual(Array.from(inOrder.entries()));
  });

});

describe('ratingHistoryFor', () => {
  it('lists one point per rated round for a player, in time order', () => {
    const points = ratingHistoryFor(
      [
        round('m2', 1, [participant('a', 2), participant('b', 1)], '2026-01-02'),
        round('m1', 1, [participant('a', 1), participant('b', 2)]),
        round('m1', 2, [participant('a', 1), participant('b', 2)]),
      ],
      'a'
    );
    expect(points.map((p) => `${p.matchId}:${p.round}`)).toEqual(['m1:1', 'm1:2', 'm2:1']);
    expect(points[0].delta).toBeGreaterThan(0);
    expect(points[2].delta).toBeLessThan(0);
  });

  it('is empty for a player with no rated rounds', () => {
    expect(ratingHistoryFor([round('m1', 1, [participant('a', 1), participant('b', 2)])], 'nobody')).toEqual([]);
  });
});

describe('matchRatingDeltas', () => {
  const history = [
    round('m1', 1, [participant('a', 1), participant('b', 2)]),
    round('m1', 2, [participant('a', 2), participant('b', 1)]),
    round('m2', 1, [participant('a', 1), participant('b', 2)], '2026-01-02'),
  ];

  it('returns the display change each player got over that match, ignoring later ones', () => {
    const deltas = matchRatingDeltas(history, 'm1');
    const replayed = replayRatings(history.slice(0, 2));
    expect(deltas.get('a')).toBe(replayed.get('a')!.lastDelta);
    expect(deltas.get('b')).toBe(replayed.get('b')!.lastDelta);
  });

  it('is empty for a match that is not rated', () => {
    expect(matchRatingDeltas(history, 'missing').size).toBe(0);
  });
});
