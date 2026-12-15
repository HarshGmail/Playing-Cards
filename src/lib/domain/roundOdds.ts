import { toCompactCard } from '@/lib/cards/compactCards';
import {
  showdownCardPoints,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import {
  expectedOptionValues,
  legalMoveOptions,
  type MoveOption,
  type OptionValue,
  type PutDownPick,
} from './moveQuality';
import {
  applyPutDown,
  applyShow,
  handTotals,
  pickOptions,
  turnPlayerOf,
  type PickOptions,
  type PickSource,
  type PutDownMove,
  type ShowdownTable,
} from './onlineShowdown';

export const SIMULATIONS = 2000;
export const MAX_TURNS = 300;
export const POLICY_TEMPERATURE = 3;
export const SHOW_WAIT_PROBABILITY = 0.3;

const MAX_CACHED_HANDS = 20000;

const PERCENT = 100;
const DECIMAL_SCALE = 10;
const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const DEAL_SEED_MULTIPLIER = 0x9e3779b1;
const MULBERRY_INCREMENT = 0x6d2b79f5;
const MULBERRY_FIRST_SHIFT = 15;
const MULBERRY_SECOND_SHIFT = 7;
const MULBERRY_THIRD_SHIFT = 14;
const MULBERRY_ODD_MASK = 1;
const MULBERRY_SPREAD_MASK = 61;
const UINT32_RANGE = 2 ** 32;

export interface SeatOdds {
  seat: number;
  playerId: string;
  winPct: number;
  expectedTotal: number;
}

export interface DealOdds {
  simulations: number;
  seats: SeatOdds[];
}

export interface DealOddsInput {
  table: ShowdownTable;
  seed: number;
  simulations?: number;
  maxTurns?: number;
}

export interface SimulatedShow {
  kind: 'show';
}

export interface SimulatedPutDown {
  kind: 'put-down';
  move: PutDownMove;
}

export type SimulatedTurn = SimulatedShow | SimulatedPutDown;

interface SimulatedDeal {
  winnerPlayerId: string | null;
  finalTotals: Record<string, number>;
}

export function hashText(text: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), FNV_PRIME) >>> 0;
  }
  return hash;
}

export function oddsSeedFor(matchId: string, dealNumber: number): number {
  return (hashText(matchId) ^ Math.imul(dealNumber, DEAL_SEED_MULTIPLIER)) >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + MULBERRY_INCREMENT) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> MULBERRY_FIRST_SHIFT), mixed | MULBERRY_ODD_MASK);
    mixed ^=
      mixed + Math.imul(mixed ^ (mixed >>> MULBERRY_SECOND_SHIFT), mixed | MULBERRY_SPREAD_MASK);
    return ((mixed ^ (mixed >>> MULBERRY_THIRD_SHIFT)) >>> 0) / UINT32_RANGE;
  };
}

function randomBelowFrom(nextUnit: () => number): RandomBelow {
  return (exclusiveMax) => Math.floor(nextUnit() * exclusiveMax);
}

export function seededRandomBelow(seed: number): RandomBelow {
  return randomBelowFrom(mulberry32(seed));
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * DECIMAL_SCALE) / DECIMAL_SCALE;
}

function isStrictlyLowest(totals: Record<string, number>, playerId: string): boolean {
  return Object.entries(totals).every(
    ([otherId, total]) => otherId === playerId || totals[playerId] < total
  );
}

const shoePointsByDeck = new WeakMap<ShowdownCardCode[], number>();
const legalOptionsByHand = new Map<string, MoveOption[]>();
const cardPointsByKey = new Map<string, number>();

function cardPointsOf(code: ShowdownCardCode, jokerRank: ShowdownRank): number {
  const key = `${jokerRank}|${code}`;
  const cached = cardPointsByKey.get(key);
  if (cached !== undefined) return cached;
  const points = showdownCardPoints(code, jokerRank);
  cardPointsByKey.set(key, points);
  return points;
}

function totalPointsOf(codes: ShowdownCardCode[], jokerRank: ShowdownRank): number {
  return codes.reduce((sum, code) => sum + cardPointsOf(code, jokerRank), 0);
}

function shoePointsOf(table: ShowdownTable): number {
  const cached = shoePointsByDeck.get(table.shuffledDeck);
  if (cached !== undefined) return cached;
  const total = totalPointsOf(table.shuffledDeck, table.jokerRank);
  shoePointsByDeck.set(table.shuffledDeck, total);
  return total;
}

function unknownAveragePoints(table: ShowdownTable, hand: ShowdownCardCode[]): number {
  const seenCards = [...hand, ...table.openPile, table.jokerCard];
  const unknownCount = table.shuffledDeck.length - seenCards.length;
  if (unknownCount <= 0) return 0;
  const unknownTotal = shoePointsOf(table) - totalPointsOf(seenCards, table.jokerRank);
  return unknownTotal / unknownCount;
}

function legalOptionsOf(heldCompact: string[], openCard: string): MoveOption[] {
  const key = `${openCard}|${heldCompact.join('')}`;
  const cached = legalOptionsByHand.get(key);
  if (cached !== undefined) return cached;
  if (legalOptionsByHand.size >= MAX_CACHED_HANDS) legalOptionsByHand.clear();
  const options = legalMoveOptions(heldCompact, openCard);
  legalOptionsByHand.set(key, options);
  return options;
}

function isPickPlayable(pick: PutDownPick, pickable: PickOptions): boolean {
  if (pick === 'open') return pickable.open;
  if (pick === 'closed') return pickable.closed || !pickable.open;
  return true;
}

function pickSourceFor(pick: PutDownPick, pickable: PickOptions): PickSource | null {
  if (pick === 'open') return 'open';
  if (pick === 'closed' && pickable.closed) return 'closed';
  return null;
}

function takeCardsByCompact(compactCards: string[], hand: ShowdownCardCode[]): ShowdownCardCode[] {
  const remaining = [...hand];
  return compactCards.map((compact) => {
    const index = remaining.findIndex((code) => toCompactCard(code) === compact);
    return remaining.splice(index, 1)[0];
  });
}

function softmaxChoice(candidates: OptionValue[], nextUnit: () => number): OptionValue {
  const lowestExpected = Math.min(...candidates.map((candidate) => candidate.expectedTotal));
  const weights = candidates.map((candidate) =>
    Math.exp(-(candidate.expectedTotal - lowestExpected) / POLICY_TEMPERATURE)
  );
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  let threshold = nextUnit() * weightSum;
  for (let index = 0; index < candidates.length; index += 1) {
    threshold -= weights[index];
    if (threshold < 0) return candidates[index];
  }
  return candidates[candidates.length - 1];
}

function softPutDown(
  table: ShowdownTable,
  playerId: string,
  nextUnit: () => number
): PutDownMove | null {
  const hand = table.hands[playerId] ?? [];
  const openCard = table.openPile[table.openPile.length - 1];
  const pickable = pickOptions(table);
  const heldCompact = hand.map(toCompactCard);
  const compactOpen = toCompactCard(openCard);
  const candidates = expectedOptionValues(
    heldCompact,
    compactOpen,
    unknownAveragePoints(table, hand),
    table.jokerRank,
    legalOptionsOf(heldCompact, compactOpen)
  ).filter(({ option }) => isPickPlayable(option.pick, pickable));
  if (candidates.length === 0) return null;
  const { option } = softmaxChoice(candidates, nextUnit);
  return {
    discard: takeCardsByCompact(option.discard, hand),
    pick: pickSourceFor(option.pick, pickable),
  };
}

function seatTotalsOf(table: ShowdownTable): Record<string, number> {
  return Object.fromEntries(
    table.seats.map((playerId) => [
      playerId,
      totalPointsOf(table.hands[playerId] ?? [], table.jokerRank),
    ])
  );
}

export function simulatedTurnFor(table: ShowdownTable, nextUnit: () => number): SimulatedTurn {
  const playerId = turnPlayerOf(table);
  const mayShow = isStrictlyLowest(seatTotalsOf(table), playerId);
  if (mayShow && nextUnit() >= SHOW_WAIT_PROBABILITY) return { kind: 'show' };
  const move = softPutDown(table, playerId, nextUnit);
  return move === null ? { kind: 'show' } : { kind: 'put-down', move };
}

function advanceTable(
  table: ShowdownTable,
  turn: SimulatedTurn,
  randomBelow: RandomBelow
): ShowdownTable {
  const playerId = turnPlayerOf(table);
  if (turn.kind === 'show') return applyShow(table, playerId);
  return applyPutDown(table, playerId, turn.move, randomBelow);
}

function outcomeOf(table: ShowdownTable): SimulatedDeal {
  const { reveal } = table;
  if (reveal === null) return { winnerPlayerId: null, finalTotals: handTotals(table) };
  return {
    winnerPlayerId: reveal.correct ? reveal.showerId : null,
    finalTotals: reveal.totals,
  };
}

function redealUnseenCards(table: ShowdownTable, randomBelow: RandomBelow): ShowdownTable {
  return { ...table, closedDeck: fisherYatesShuffle(table.closedDeck, randomBelow) };
}

function playOutDeal(
  table: ShowdownTable,
  nextUnit: () => number,
  maxTurns: number
): SimulatedDeal {
  const randomBelow = randomBelowFrom(nextUnit);
  let current = redealUnseenCards(table, randomBelow);
  for (let turn = 0; turn < maxTurns && current.reveal === null; turn += 1) {
    current = advanceTable(current, simulatedTurnFor(current, nextUnit), randomBelow);
  }
  return outcomeOf(current);
}

export function dealOdds({
  table,
  seed,
  simulations = SIMULATIONS,
  maxTurns = MAX_TURNS,
}: DealOddsInput): DealOdds {
  const nextUnit = mulberry32(seed);
  const winCounts: Record<string, number> = Object.fromEntries(
    table.seats.map((playerId) => [playerId, 0])
  );
  const totalSums: Record<string, number> = Object.fromEntries(
    table.seats.map((playerId) => [playerId, 0])
  );
  for (let simulation = 0; simulation < simulations; simulation += 1) {
    const deal = playOutDeal(table, nextUnit, maxTurns);
    if (deal.winnerPlayerId !== null) winCounts[deal.winnerPlayerId] += 1;
    for (const playerId of table.seats) totalSums[playerId] += deal.finalTotals[playerId];
  }
  return {
    simulations,
    seats: table.seats.map((playerId, seat) => ({
      seat,
      playerId,
      winPct: roundToOneDecimal((winCounts[playerId] / simulations) * PERCENT),
      expectedTotal: roundToOneDecimal(totalSums[playerId] / simulations),
    })),
  };
}
