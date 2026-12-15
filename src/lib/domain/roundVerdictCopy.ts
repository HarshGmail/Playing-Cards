import type { ShowdownRevealInsight } from './onlineShowdown';
import type { LuckCounts } from './roundLuck';
import type { RoundVerdict } from './roundVerdict';

export const ROUND_INSIGHT_CAPTION = 'Chance at the deal is a model estimate.';

const YOU = 'You';
const YOU_LOWER = 'you';
const YOUR = 'your';

export interface RoundVerdictLineInput {
  insight: ShowdownRevealInsight | null | undefined;
  viewerSeat: number | null;
  nameOfSeat: (seat: number) => string;
}

interface Viewpoint {
  viewerSeat: number | null;
  nameOfSeat: (seat: number) => string;
}

function isViewer(seat: number, { viewerSeat }: Viewpoint): boolean {
  return seat === viewerSeat;
}

function subjectAtStart(seat: number, viewpoint: Viewpoint): string {
  return isViewer(seat, viewpoint) ? YOU : viewpoint.nameOfSeat(seat);
}

function subjectInSentence(seat: number, viewpoint: Viewpoint): string {
  return isViewer(seat, viewpoint) ? YOU_LOWER : viewpoint.nameOfSeat(seat);
}

function possessiveOf(seat: number, viewpoint: Viewpoint): string {
  return isViewer(seat, viewpoint) ? YOUR : `${viewpoint.nameOfSeat(seat)}'s`;
}

function chancePctOf(insight: ShowdownRevealInsight, seat: number): number {
  return insight.winChancePct[seat];
}

function clutchLine(
  insight: ShowdownRevealInsight,
  verdict: RoundVerdict,
  viewpoint: Viewpoint
): string {
  const winner = verdict.winnerSeat;
  return `What a clutch! ${subjectAtStart(winner, viewpoint)} had the lowest chance (${chancePctOf(insight, winner)}%) and won.`;
}

function beVerbOf(seat: number, viewpoint: Viewpoint): string {
  return isViewer(seat, viewpoint) ? 'were' : 'was';
}

function againstTheOddsLine(verdict: RoundVerdict, viewpoint: Viewpoint): string {
  const { winnerSeat, favouriteSeat, favouritePct } = verdict;
  return `Hard game: ${subjectInSentence(winnerSeat, viewpoint)} won, but ${subjectInSentence(favouriteSeat, viewpoint)} ${beVerbOf(favouriteSeat, viewpoint)} the favourite at ${favouritePct}%.`;
}

function lowestButLostLine(lowestSeat: number, viewpoint: Viewpoint): string {
  return `${subjectAtStart(lowestSeat, viewpoint)} had the lowest total but the round went to someone else.`;
}

function favouriteWonLine(verdict: RoundVerdict, viewpoint: Viewpoint): string {
  return `The odds went ${possessiveOf(verdict.winnerSeat, viewpoint)} way.`;
}

export function roundVerdictLine({
  insight,
  viewerSeat,
  nameOfSeat,
}: RoundVerdictLineInput): string | null {
  const verdict = insight?.verdict;
  if (!insight || !verdict) return null;
  const viewpoint: Viewpoint = { viewerSeat, nameOfSeat };
  switch (verdict.kind) {
    case 'clutch':
      return clutchLine(insight, verdict, viewpoint);
    case 'against-the-odds':
      return againstTheOddsLine(verdict, viewpoint);
    case 'lowest-but-lost':
      return verdict.lowestTotalSeat === null
        ? null
        : lowestButLostLine(verdict.lowestTotalSeat, viewpoint);
    case 'favourite-won':
      return favouriteWonLine(verdict, viewpoint);
  }
}

export function luckLine({
  freeMatchesReceived,
  freeMatchesMissed,
  forcedDraws,
}: LuckCounts): string {
  return `Free matches received ${freeMatchesReceived}, missed ${freeMatchesMissed} · Forced draws ${forcedDraws}`;
}
