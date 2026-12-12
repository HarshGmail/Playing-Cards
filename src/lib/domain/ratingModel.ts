export const DEFAULT_MU = 25;
export const DEFAULT_SIGMA = DEFAULT_MU / 3;
export const PERFORMANCE_NOISE = DEFAULT_MU / 6;
export const SKILL_DRIFT = DEFAULT_MU / 300;
export const SIGMA_FLOOR = 1;
export const CONSERVATIVE_SIGMAS = 3;
export const TYPICAL_ESTABLISHED_SIGMA = 4;
export const MIN_TABLE_WEIGHT = 1;
export const MAX_TABLE_WEIGHT = 3;

export interface Skill {
  mu: number;
  sigma: number;
}

export interface RankedSkill extends Skill {
  rank: number;
}

export function conservativeSkill({ mu, sigma }: Skill): number {
  return mu - CONSERVATIVE_SIGMAS * sigma;
}

export const BASELINE_SKILL = conservativeSkill({
  mu: DEFAULT_MU,
  sigma: TYPICAL_ESTABLISHED_SIGMA,
});

export function newcomerSkill(): Skill {
  return { mu: DEFAULT_MU, sigma: DEFAULT_SIGMA };
}

function strengthsOf(players: RankedSkill[], scale: number): number[] {
  return players.map((player) => Math.exp(player.mu / scale));
}

function strengthAtOrBehind(players: RankedSkill[], strengths: number[], rank: number): number {
  return players.reduce(
    (total, player, index) => (player.rank >= rank ? total + strengths[index] : total),
    0
  );
}

export function tableWeight(playerCount: number): number {
  return Math.min(MAX_TABLE_WEIGHT, Math.max(MIN_TABLE_WEIGHT, Math.log2(playerCount)));
}

export function updateSkills(
  players: RankedSkill[],
  weight: number = tableWeight(players.length)
): Skill[] {
  const dynamicVariances = players.map((player) => player.sigma ** 2 + SKILL_DRIFT ** 2);
  const pooledVariance = dynamicVariances.reduce(
    (total, variance) => total + variance + PERFORMANCE_NOISE ** 2,
    0
  );
  const scale = Math.sqrt(pooledVariance);
  const strengths = strengthsOf(players, scale);
  const distinctRanks = Array.from(new Set(players.map((player) => player.rank)));
  const tieSizeOf = (rank: number) => players.filter((player) => player.rank === rank).length;

  return players.map((player, index) => {
    let gradient = 1 / tieSizeOf(player.rank);
    let curvature = 0;
    for (const groupRank of distinctRanks) {
      if (groupRank > player.rank) continue;
      const share = strengths[index] / strengthAtOrBehind(players, strengths, groupRank);
      gradient -= share;
      curvature += share * (1 - share);
    }
    const variance = 1 / (1 / dynamicVariances[index] + (weight * curvature) / pooledVariance);
    return {
      mu: player.mu + (weight * variance * gradient) / scale,
      sigma: Math.max(SIGMA_FLOOR, Math.sqrt(variance)),
    };
  });
}
