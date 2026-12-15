import type { SeatOdds } from './roundOdds';

export type RoundVerdictKind = 'expected' | 'against-the-odds' | 'clutch' | 'lowest-but-lost';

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
  winnerChancePct,
  fairSharePct,
  winnerHadLowestChance,
  lowestTotalSeat,
}: {
  winnerSeat: number;
  winnerChancePct: number;
  fairSharePct: number;
  winnerHadLowestChance: boolean;
  lowestTotalSeat: number | null;
}): RoundVerdictKind {
  if (winnerHadLowestChance) return 'clutch';
  if (lowestTotalSeat !== null && lowestTotalSeat !== winnerSeat) return 'lowest-but-lost';
  if (winnerChancePct < fairSharePct) return 'against-the-odds';
  return 'expected';
}

export function roundVerdict({ seats, winnerSeat, totalsAtShow }: RoundVerdictInput): RoundVerdict {
  const chances = seats.map((seat) => seat.winPct);
  const winnerChancePct = chances[winnerSeat];
  const fairSharePct = PERCENT / seats.length;
  const winnerHadLowestChance = uniqueLowestSeat(chances) === winnerSeat;
  const lowestTotalSeat = uniqueLowestSeat(totalsAtShow);
  return {
    kind: verdictKindOf({
      winnerSeat,
      winnerChancePct,
      fairSharePct,
      winnerHadLowestChance,
      lowestTotalSeat,
    }),
    winnerSeat,
    winnerChancePct,
    fairSharePct,
    lowestChancePct: Math.min(...chances),
    winnerHadLowestChance,
    lowestTotalSeat,
    winnerHadLowestTotal: lowestTotalSeat === winnerSeat,
  };
}
