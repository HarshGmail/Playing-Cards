import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MU,
  DEFAULT_SIGMA,
  MAX_TABLE_WEIGHT,
  Skill,
  RankedSkill,
  tableWeight,
  updateSkills,
} from './ratingModel';

function freshSkill(): Skill {
  return { mu: DEFAULT_MU, sigma: DEFAULT_SIGMA };
}

function freshTable(playerCount: number): RankedSkill[] {
  return Array.from({ length: playerCount }, (_, index) => ({ ...freshSkill(), rank: index + 1 }));
}

describe('tableWeight', () => {
  it('is 1 at two players, so a head-to-head round is unchanged', () => {
    expect(tableWeight(2)).toBe(1);
  });

  it('is about 2.6 at six players', () => {
    expect(tableWeight(6)).toBeCloseTo(Math.log2(6));
    expect(tableWeight(6)).toBeCloseTo(2.6, 1);
  });

  it('grows with the table size', () => {
    expect(tableWeight(4)).toBeGreaterThan(tableWeight(2));
    expect(tableWeight(6)).toBeGreaterThan(tableWeight(4));
  });

  it('is capped at MAX_TABLE_WEIGHT for large tables', () => {
    expect(tableWeight(8)).toBe(MAX_TABLE_WEIGHT);
    expect(tableWeight(12)).toBe(MAX_TABLE_WEIGHT);
  });
});

describe('table weight in updateSkills', () => {
  it('moves a six-player winner further than a two-player winner at equal ratings', () => {
    const [twoPlayerWinner] = updateSkills(freshTable(2));
    const [sixPlayerWinner] = updateSkills(freshTable(6));
    expect(sixPlayerWinner.mu - DEFAULT_MU).toBeGreaterThan(twoPlayerWinner.mu - DEFAULT_MU);
  });

  it('shrinks uncertainty more at six players than the unweighted update would', () => {
    const [unweightedSixPlayerWinner] = updateSkills(freshTable(6), 1);
    const [weightedSixPlayerWinner] = updateSkills(freshTable(6));
    expect(weightedSixPlayerWinner.sigma).toBeLessThan(unweightedSixPlayerWinner.sigma);
  });

  it('gives the same result when the weight is passed explicitly as the table size implies', () => {
    const implicit = updateSkills(freshTable(6));
    const explicit = updateSkills(freshTable(6), tableWeight(6));
    expect(explicit).toEqual(implicit);
  });

  it('is deterministic for the same table', () => {
    const table = freshTable(5);
    expect(updateSkills(table)).toEqual(updateSkills(table));
  });

  it('is independent of the order players are listed in', () => {
    const table = [
      { mu: 27, sigma: 6, rank: 1 },
      { mu: 25, sigma: 8.33, rank: 2 },
      { mu: 23, sigma: 4, rank: 3 },
      { mu: 26, sigma: 5, rank: 4 },
    ];
    const forward = updateSkills(table);
    const reversed = updateSkills([...table].reverse()).reverse();
    expect(reversed).toEqual(forward);
  });

  it('moves winners up and losers down at every table size', () => {
    for (let playerCount = 2; playerCount <= 10; playerCount++) {
      const updated = updateSkills(freshTable(playerCount));
      expect(updated[0].mu).toBeGreaterThan(DEFAULT_MU);
      expect(updated[playerCount - 1].mu).toBeLessThan(DEFAULT_MU);
    }
  });
});
