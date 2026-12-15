import { describe, expect, it } from 'vitest';
import { buildShoe, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import { fisherYatesShuffle } from '@/lib/cards/shuffle';
import { startRound, type ShowdownTable } from './onlineShowdown';
import {
  dealOdds,
  mulberry32,
  oddsSeedFor,
  seededRandomBelow,
  simulatedTurnFor,
} from './roundOdds';

const TEST_SIMULATIONS = 200;
const SEED = 2026;
const MATCH_ID = 'match-round-odds';
const FIRST_DEAL_NUMBER = 1;
const SECOND_DEAL_NUMBER = 2;
const SHUFFLE_SEED = 7;
const MOST_SIMULATIONS_PCT = 90;
const HUNDRED = 100;

function dealtTable(
  handsBySeat: ShowdownCardCode[][],
  seats: string[],
  jokerCard: ShowdownCardCode,
  firstOpenCard: ShowdownCardCode,
  decks: number
): ShowdownTable {
  const dealt = handsBySeat[0].flatMap((_, index) => handsBySeat.map((hand) => hand[index]));
  const used = new Set([...dealt, jokerCard, firstOpenCard]);
  const rest = buildShoe(decks).filter((card) => !used.has(card));
  return startRound({
    round: 1,
    dealNumber: FIRST_DEAL_NUMBER,
    decks,
    seats,
    shuffledDeck: [...dealt, jokerCard, firstOpenCard, ...rest],
  });
}

function shuffledTable(playerCount: number): ShowdownTable {
  const seats = Array.from({ length: playerCount }, (_, index) => `player-${index}`);
  return startRound({
    round: 1,
    dealNumber: FIRST_DEAL_NUMBER,
    decks: 1,
    seats,
    shuffledDeck: fisherYatesShuffle(buildShoe(1), seededRandomBelow(SHUFFLE_SEED)),
  });
}

function chanceOf(odds: ReturnType<typeof dealOdds>, playerId: string): number {
  const seat = odds.seats.find((entry) => entry.playerId === playerId);
  if (!seat) throw new Error(`No seat for ${playerId}`);
  return seat.winPct;
}

describe('dealOdds', () => {
  it('gives identical odds for the same deal and seed', () => {
    const table = shuffledTable(3);
    const first = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    const second = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    expect(second).toEqual(first);
  });

  it('keeps every chance between 0 and 100 and sums to about 100', () => {
    const table = shuffledTable(3);
    const odds = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    for (const seat of odds.seats) {
      expect(seat.winPct).toBeGreaterThanOrEqual(0);
      expect(seat.winPct).toBeLessThanOrEqual(HUNDRED);
    }
    const total = odds.seats.reduce((sum, seat) => sum + seat.winPct, 0);
    expect(total).toBeCloseTo(HUNDRED, 0);
  });

  it('gives the seat with the much lower hand the highest chance', () => {
    const seats = ['low', 'high'];
    const low = ['AS.0', '2S.0', '3S.0', '4S.0', '5S.0', '6S.0', 'AH.0'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([low, high], seats, '8D.0', '9C.0', 1);
    const odds = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    expect(chanceOf(odds, 'low')).toBeGreaterThan(chanceOf(odds, 'high'));
    expect(chanceOf(odds, 'low')).toBeGreaterThan(MOST_SIMULATIONS_PCT);
  });

  it('gives a seat holding only zero-point cards the win in most simulations', () => {
    const seats = ['high', 'zero'];
    const zero = ['8S.0', '8H.0', '8C.0', 'X1.0', 'X2.0', '8S.1', '8H.1'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([high, zero], seats, '8D.0', '9C.0', 2);
    const odds = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    expect(chanceOf(odds, 'zero')).toBeGreaterThan(MOST_SIMULATIONS_PCT);
  });

  it('reports the expected final total of each seat, lower for the zero-point seat', () => {
    const seats = ['high', 'zero'];
    const zero = ['8S.0', '8H.0', '8C.0', 'X1.0', 'X2.0', '8S.1', '8H.1'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([high, zero], seats, '8D.0', '9C.0', 2);
    const odds = dealOdds({ table, seed: SEED, simulations: TEST_SIMULATIONS });
    const zeroSeat = odds.seats.find((seat) => seat.playerId === 'zero');
    const highSeat = odds.seats.find((seat) => seat.playerId === 'high');
    expect(zeroSeat?.expectedTotal).toBeGreaterThanOrEqual(0);
    expect(zeroSeat?.expectedTotal).toBeLessThan(highSeat?.expectedTotal ?? 0);
  });

  it('uses the simulation count it is given', () => {
    const table = shuffledTable(2);
    expect(dealOdds({ table, seed: SEED, simulations: 50 }).simulations).toBe(50);
  });
});

describe('simulatedTurnFor', () => {
  const ABOVE_WAIT_PROBABILITY_UNIT = 0.99;
  const BELOW_WAIT_PROBABILITY_UNIT = 0;

  it('calls Show when the turn seat is strictly lowest and does not wait', () => {
    const seats = ['zero', 'high'];
    const zero = ['8S.0', '8H.0', '8C.0', 'X1.0', 'X2.0', '8S.1', '8H.1'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([zero, high], seats, '8D.0', '9C.0', 2);
    expect(simulatedTurnFor(table, () => ABOVE_WAIT_PROBABILITY_UNIT)).toEqual({ kind: 'show' });
  });

  it('waits one turn and puts down a card when the wait draw is below the probability', () => {
    const seats = ['zero', 'high'];
    const zero = ['8S.0', '8H.0', '8C.0', 'X1.0', 'X2.0', '8S.1', '8H.1'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([zero, high], seats, '8D.0', '9C.0', 2);
    const turn = simulatedTurnFor(table, () => BELOW_WAIT_PROBABILITY_UNIT);
    expect(turn.kind).toBe('put-down');
  });

  it('puts down a card from the hand otherwise', () => {
    const seats = ['high', 'low'];
    const low = ['AS.0', '2S.0', '3S.0', '4S.0', '5S.0', '6S.0', 'AH.0'];
    const high = ['KS.0', 'QS.0', 'JS.0', 'TS.0', 'KH.0', 'QH.0', 'JH.0'];
    const table = dealtTable([high, low], seats, '8D.0', '9C.0', 1);
    const turn = simulatedTurnFor(table, mulberry32(SEED));
    expect(turn.kind).toBe('put-down');
    if (turn.kind !== 'put-down') return;
    for (const card of turn.move.discard) expect(high).toContain(card);
  });
});

describe('oddsSeedFor and mulberry32', () => {
  it('derives a different seed for each deal of the same match', () => {
    expect(oddsSeedFor(MATCH_ID, FIRST_DEAL_NUMBER)).not.toBe(
      oddsSeedFor(MATCH_ID, SECOND_DEAL_NUMBER)
    );
  });

  it('produces the same unit values for the same seed, all inside [0, 1)', () => {
    const first = mulberry32(SEED);
    const second = mulberry32(SEED);
    for (let draw = 0; draw < 100; draw += 1) {
      const value = first();
      expect(value).toBe(second());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
