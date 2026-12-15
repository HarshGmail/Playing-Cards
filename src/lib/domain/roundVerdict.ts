import type { SeatOdds } from './roundOdds';

export type RoundVerdictKind = 'favourite-won' | 'against-the-odds' | 'clutch' | 'lowest-but-lost';

export interface RoundVerdictInput {
  seats: SeatOdds[];
  winnerSeat: number;
  totalsAtShow: number[];
}

export interface RoundVerdict {
  kind: RoundVerdictKind;
  winnerSeat: number;
  winnerChancePct: number;
  fairSharePct: number;
  lowestChancePct: number;
  favouriteSeat: number;
  favouritePct: number;
  winnerHadLowestChance: boolean;
  lowestTotalSeat: number | null;
  winnerHadLowestTotal: boolean;
}

const PERCENT = 100;

export function uniqueLowestSeat(values: number[]): number | null {
  const lowest = Math.min(...values);
  const holders = values.flatMap((value, seat) => (value === lowest ? [seat] : []));
  return holders.length === 1 ? holders[0] : null;
}

function verdictKindOf({
  winnerSeat,
  winnerHadLowestChance,
  winnerHadHighestChance,
  lowestTotalSeat,
}: {
  winnerSeat: number;
  winnerHadLowestChance: boolean;
  winnerHadHighestChance: boolean;
  lowestTotalSeat: number | null;
}): RoundVerdictKind {
  if (winnerHadLowestChance) return 'clutch';
  if (lowestTotalSeat !== null && lowestTotalSeat !== winnerSeat) return 'lowest-but-lost';
  if (winnerHadHighestChance) return 'favourite-won';
  return 'against-the-odds';
}

export function roundVerdict({ seats, winnerSeat, totalsAtShow }: RoundVerdictInput): RoundVerdict {
  const chances = seats.map((seat) => seat.winPct);
  const winnerChancePct = chances[winnerSeat];
  const lowestChancePct = Math.min(...chances);
  const favouritePct = Math.max(...chances);
  const favouriteSeat = chances.indexOf(favouritePct);
  const winnerHadLowestChance = uniqueLowestSeat(chances) === winnerSeat;
  const winnerHadHighestChance = winnerChancePct === favouritePct;
  const lowestTotalSeat = uniqueLowestSeat(totalsAtShow);
  return {
    kind: verdictKindOf({
      winnerSeat,
      winnerHadLowestChance,
      winnerHadHighestChance,
      lowestTotalSeat,
    }),
    winnerSeat,
    winnerChancePct,
    fairSharePct: PERCENT / seats.length,
    lowestChancePct,
    favouriteSeat,
    favouritePct,
    winnerHadLowestChance,
    lowestTotalSeat,
    winnerHadLowestTotal: lowestTotalSeat === winnerSeat,
  };
}
