import {
  BASELINE_SKILL,
  conservativeSkill,
  DEFAULT_MU,
  DEFAULT_SIGMA,
  newcomerSkill,
  Skill,
  updateSkills,
} from './ratingModel';

export const TYPICAL_RATING = 1200;
export const DISPLAY_SCALE = 12;

export function displayRatingOf(skill: Skill): number {
  return TYPICAL_RATING + DISPLAY_SCALE * (conservativeSkill(skill) - BASELINE_SKILL);
}

export const START_RATING = Math.round(displayRatingOf({ mu: DEFAULT_MU, sigma: DEFAULT_SIGMA }));

export function roundedDisplayOf(skill: Skill): number {
  return Math.round(displayRatingOf(skill));
}

export function displayUncertainty(sigma: number | undefined = DEFAULT_SIGMA): number {
  return Math.round(DISPLAY_SCALE * sigma);
}

export interface RoundParticipant {
  playerId: string;
  rank: number;
}

export interface RatedRound {
  matchId: string;
  matchCreatedAt: Date;
  round: number;
  at: Date;
  participants: RoundParticipant[];
}

export interface RatingState {
  rating: number;
  mu: number;
  sigma: number;
  peakRating: number;
  ratedRounds: number;
  ratedMatches: number;
  lastDelta: number;
  lastMatchId: string | null;
}

export interface RatedRoundChange {
  playerId: string;
  round: RatedRound;
  state: RatingState;
  roundDelta: number;
}

export interface RatingHistoryPoint {
  matchId: string;
  round: number;
  at: Date;
  rating: number;
  delta: number;
}

export function compareRatedRounds(a: RatedRound, b: RatedRound): number {
  const timeDiff = a.matchCreatedAt.getTime() - b.matchCreatedAt.getTime();
  if (timeDiff !== 0) return timeDiff;
  if (a.matchId !== b.matchId) return a.matchId < b.matchId ? -1 : 1;
  return a.round - b.round;
}

type RatedRoundListener = (change: RatedRoundChange) => void;

interface Participation {
  playerId: string;
  rank: number;
  skill: Skill;
  state: RatingState | undefined;
}

function participationsOf(round: RatedRound, skills: Map<string, Skill>, states: Map<string, RatingState>): Participation[] {
  return round.participants.map((participant) => ({
    playerId: participant.playerId,
    rank: participant.rank,
    skill: skills.get(participant.playerId) ?? newcomerSkill(),
    state: states.get(participant.playerId),
  }));
}

export function replayRatings(
  rounds: RatedRound[],
  onRated?: RatedRoundListener
): Map<string, RatingState> {
  const skills = new Map<string, Skill>();
  const states = new Map<string, RatingState>();
  const matchStartRatings = new Map<string, number>();

  for (const round of [...rounds].sort(compareRatedRounds)) {
    if (round.participants.length < 2) continue;
    const participations = participationsOf(round, skills, states);
    const updated = updateSkills(
      participations.map((entry) => ({ ...entry.skill, rank: entry.rank }))
    );

    participations.forEach((entry, index) => {
      const skill = updated[index];
      skills.set(entry.playerId, skill);
      const rating = roundedDisplayOf(skill);
      const previousRating = entry.state?.rating ?? START_RATING;
      const isNewMatch = entry.state?.lastMatchId !== round.matchId;
      if (isNewMatch) matchStartRatings.set(entry.playerId, previousRating);

      const state: RatingState = {
        rating,
        mu: skill.mu,
        sigma: skill.sigma,
        peakRating: Math.max(entry.state?.peakRating ?? START_RATING, rating),
        ratedRounds: (entry.state?.ratedRounds ?? 0) + 1,
        ratedMatches: (entry.state?.ratedMatches ?? 0) + (isNewMatch ? 1 : 0),
        lastDelta: rating - matchStartRatings.get(entry.playerId)!,
        lastMatchId: round.matchId,
      };
      states.set(entry.playerId, state);
      onRated?.({ playerId: entry.playerId, round, state, roundDelta: rating - previousRating });
    });
  }

  return states;
}

export function ratingHistoryFor(rounds: RatedRound[], playerId: string): RatingHistoryPoint[] {
  const history: RatingHistoryPoint[] = [];
  replayRatings(rounds, ({ playerId: ratedPlayerId, round, state, roundDelta }) => {
    if (ratedPlayerId !== playerId) return;
    history.push({
      matchId: round.matchId,
      round: round.round,
      at: round.at,
      rating: state.rating,
      delta: roundDelta,
    });
  });
  return history;
}

export function roundsThroughMatch(rounds: RatedRound[], matchId: string): RatedRound[] {
  const sorted = [...rounds].sort(compareRatedRounds);
  const lastIndex = sorted.map((round) => round.matchId).lastIndexOf(matchId);
  return lastIndex === -1 ? [] : sorted.slice(0, lastIndex + 1);
}

export function matchRatingDeltas(rounds: RatedRound[], matchId: string): Map<string, number> {
  const deltas = new Map<string, number>();
  const states = replayRatings(roundsThroughMatch(rounds, matchId));
  for (const round of rounds) {
    if (round.matchId !== matchId) continue;
    for (const { playerId } of round.participants) {
      const state = states.get(playerId);
      if (state?.lastMatchId === matchId) deltas.set(playerId, state.lastDelta);
    }
  }
  return deltas;
}
