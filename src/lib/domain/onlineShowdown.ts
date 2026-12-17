import { RANKS, type Rank } from '@/lib/cards/card';
import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import {
  HAND_SIZE,
  isPrintedJoker,
  isSevenOfHearts,
  isSkipCard,
  parseShowdownCard,
  rankOf,
  sameFace,
  showdownHandTotal,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import { WRONG_SHOW_PENALTY } from './showdownStats';
import type { SeatLuck } from './roundLuck';
import type { RoundVerdict } from './roundVerdict';

export type DiscardKind = 'single' | 'identical-pair' | 'three-of-a-kind' | 'sequence';

export interface Discard {
  kind: DiscardKind;
  cards: ShowdownCardCode[];
}

export type PickSource = 'open' | 'closed';

export interface PutDownMove {
  discard: ShowdownCardCode[];
  pick: PickSource | null;
}

export interface PickOptions {
  open: boolean;
  closed: boolean;
}

export interface TableEvent {
  seq: number;
  kind: 'put-down' | 'show';
  playerId: string;
  lap: number;
  discard: ShowdownCardCode[];
  discardKind: DiscardKind | null;
  matchedOpenCard: boolean;
  pick: PickSource | null;
  pickedOpenCard: ShowdownCardCode | null;
  drawnCard: ShowdownCardCode | null;
  skippedPlayerId: string | null;
  pickTwoPlayerId: string | null;
  penaltyCards: ShowdownCardCode[];
  reshuffled: boolean;
}

export type PublicTableEvent = Omit<TableEvent, 'drawnCard' | 'penaltyCards'> & {
  penaltyCardCount: number;
};

export interface LapSnapshot {
  lap: number;
  moveCount: number;
  handTotals: Record<string, number>;
  cardCounts: Record<string, number>;
}

export interface ShowdownRevealInsight {
  winChancePct: number[];
  luck: SeatLuck[];
  verdict: RoundVerdict | null;
}

export interface ShowdownReveal {
  showerId: string;
  correct: boolean;
  totals: Record<string, number>;
  scores: Record<string, number>;
  hands: Record<string, ShowdownCardCode[]>;
  lapTotals?: Record<string, number[]>;
  insight?: ShowdownRevealInsight;
}

export interface ShowdownTable {
  round: number;
  dealNumber: number;
  decks: number;
  seats: string[];
  firstSeat: number;
  shuffledDeck: ShowdownCardCode[];
  jokerCard: ShowdownCardCode;
  jokerRank: ShowdownRank;
  hands: Record<string, ShowdownCardCode[]>;
  closedDeck: ShowdownCardCode[];
  openPile: ShowdownCardCode[];
  topSet: ShowdownCardCode[];
  turnSeat: number;
  seatAdvances: number;
  lap: number;
  moveCount: number;
  reshuffles: number;
  log: TableEvent[];
  lapSnapshots: LapSnapshot[];
  reveal: ShowdownReveal | null;
}

export type OnlinePhase = 'idle' | 'playing' | 'revealed';

export interface OnlineGameSnapshot {
  version: number;
  table: ShowdownTable | null;
  roundRecorded?: boolean;
}

export interface OnlineSeatView {
  playerId: string;
  cardCount: number;
}

export interface OnlineTableView {
  round: number;
  dealNumber: number;
  decks: number;
  seats: OnlineSeatView[];
  firstPlayerId: string;
  turnPlayerId: string | null;
  lap: number;
  moveCount: number;
  jokerCard: ShowdownCardCode;
  jokerRank: ShowdownRank;
  openCard: ShowdownCardCode | null;
  topSet: ShowdownCardCode[];
  openPileCount: number;
  closedCount: number;
  canPickOpen: boolean;
  lastEvent: PublicTableEvent | null;
  myHand: ShowdownCardCode[] | null;
  canShow: boolean;
  reveal: ShowdownReveal | null;
}

export interface OnlineShowdownView {
  version: number;
  phase: OnlinePhase;
  roundRecorded: boolean;
  table: OnlineTableView | null;
}

export class IllegalTableActionError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'IllegalTableActionError';
  }
}

const PAIR_SIZE = 2;
const SET_SIZE = 3;
const PENALTY_DRAW_COUNT = 2;
const OPEN_JOKER_AND_FIRST_OPEN_CARD = 2;
const SKIPPING_STEPS = 2;
const NORMAL_STEPS = 1;
const THREE_OF_A_KIND_RANKS: ShowdownRank[] = ['J', 'Q', 'K'];

function illegal(code: string, message: string): IllegalTableActionError {
  return new IllegalTableActionError(code, message);
}

function topOf<T>(pile: readonly T[]): T | null {
  return pile.length > 0 ? pile[pile.length - 1] : null;
}

function runIndex(rank: ShowdownRank): number {
  return RANKS.indexOf(rank as Rank);
}

function isIdenticalPair([first, second]: ShowdownCardCode[]): boolean {
  return !isPrintedJoker(first) && sameFace(first, second);
}

function isFaceThreeOfAKind(cards: ShowdownCardCode[]): boolean {
  const rank = rankOf(cards[0]);
  return THREE_OF_A_KIND_RANKS.includes(rank) && cards.every((card) => rankOf(card) === rank);
}

function orderedSequence(cards: ShowdownCardCode[]): ShowdownCardCode[] | null {
  const parsed = cards.map(parseShowdownCard);
  const suit = parsed[0].suit;
  if (suit === null || parsed.some((card) => card.suit !== suit)) return null;
  const ordered = [...parsed].sort((a, b) => runIndex(a.rank) - runIndex(b.rank));
  const consecutive = ordered.every(
    (card, index) => index === 0 || runIndex(card.rank) === runIndex(ordered[index - 1].rank) + 1
  );
  return consecutive ? ordered.map((card) => card.code) : null;
}

export function classifyDiscard(cards: ShowdownCardCode[]): Discard | null {
  if (cards.length === 0 || new Set(cards).size !== cards.length) return null;
  if (cards.length === 1) return { kind: 'single', cards: [...cards] };
  if (cards.length === PAIR_SIZE) {
    return isIdenticalPair(cards) ? { kind: 'identical-pair', cards: [...cards] } : null;
  }
  if (cards.length !== SET_SIZE) return null;
  if (isFaceThreeOfAKind(cards)) return { kind: 'three-of-a-kind', cards: [...cards] };
  const sequence = orderedSequence(cards);
  return sequence ? { kind: 'sequence', cards: sequence } : null;
}

export function topCardOf(discard: Discard): ShowdownCardCode {
  return discard.cards[discard.cards.length - 1];
}

function cardsThatMatchOpenRank(discard: Discard): ShowdownCardCode[] {
  if (discard.kind !== 'sequence') return discard.cards;
  return [discard.cards[0]];
}

export function discardMatchesOpenCard(
  discard: Discard,
  openCard: ShowdownCardCode | null
): boolean {
  if (openCard === null) return false;
  const openRank = rankOf(openCard);
  return cardsThatMatchOpenRank(discard).some((card) => rankOf(card) === openRank);
}

export function canPickUpOpenCard(openCard: ShowdownCardCode | null): boolean {
  return openCard !== null && !isSevenOfHearts(openCard);
}

export function closedDrawAvailable(closedCount: number, openPileCount: number): boolean {
  return closedCount > 0 || openPileCount > 1;
}

export function pickOptions(table: Pick<ShowdownTable, 'openPile' | 'closedDeck'>): PickOptions {
  return {
    open: canPickUpOpenCard(topOf(table.openPile)),
    closed: closedDrawAvailable(table.closedDeck.length, table.openPile.length),
  };
}

export function cardsNeededFor(playerCount: number): number {
  return HAND_SIZE * playerCount + OPEN_JOKER_AND_FIRST_OPEN_CARD;
}

export function firstSeatForRound(round: number, seatCount: number): number {
  return (((round - 1) % seatCount) + seatCount) % seatCount;
}

export function dealOrderFor(seats: string[], firstSeat: number): string[] {
  return [...seats.slice(firstSeat), ...seats.slice(0, firstSeat)];
}

export interface DealtCards {
  hands: Record<string, ShowdownCardCode[]>;
  jokerCard: ShowdownCardCode;
  firstOpenCard: ShowdownCardCode;
  closedDeck: ShowdownCardCode[];
}

export function dealHands(shuffled: readonly ShowdownCardCode[], dealOrder: string[]): DealtCards {
  const playerCount = dealOrder.length;
  const dealtCount = HAND_SIZE * playerCount;
  if (shuffled.length < cardsNeededFor(playerCount)) {
    throw illegal('NOT_ENOUGH_CARDS', 'Not enough cards for this many players. Add a deck.');
  }
  const hands: Record<string, ShowdownCardCode[]> = Object.fromEntries(
    dealOrder.map((playerId) => [playerId, [] as ShowdownCardCode[]])
  );
  for (let index = 0; index < dealtCount; index += 1) {
    hands[dealOrder[index % playerCount]].push(shuffled[index]);
  }
  return {
    hands,
    jokerCard: shuffled[dealtCount],
    firstOpenCard: shuffled[dealtCount + 1],
    closedDeck: shuffled.slice(dealtCount + OPEN_JOKER_AND_FIRST_OPEN_CARD),
  };
}

export interface StartRoundInput {
  round: number;
  dealNumber: number;
  decks: number;
  seats: string[];
  shuffledDeck: ShowdownCardCode[];
}

export function startRound({
  round,
  dealNumber,
  decks,
  seats,
  shuffledDeck,
}: StartRoundInput): ShowdownTable {
  if (seats.length < 2) throw illegal('NOT_ENOUGH_PLAYERS', 'A round needs at least two players.');
  const firstSeat = firstSeatForRound(round, seats.length);
  const dealt = dealHands(shuffledDeck, dealOrderFor(seats, firstSeat));
  return {
    round,
    dealNumber,
    decks,
    seats: [...seats],
    firstSeat,
    shuffledDeck: [...shuffledDeck],
    jokerCard: dealt.jokerCard,
    jokerRank: rankOf(dealt.jokerCard),
    hands: dealt.hands,
    closedDeck: dealt.closedDeck,
    openPile: [dealt.firstOpenCard],
    topSet: [dealt.firstOpenCard],
    turnSeat: firstSeat,
    seatAdvances: 0,
    lap: 1,
    moveCount: 0,
    reshuffles: 0,
    log: [],
    lapSnapshots: [],
    reveal: null,
  };
}

export function phaseOf(table: ShowdownTable | null): OnlinePhase {
  if (!table) return 'idle';
  return table.reveal ? 'revealed' : 'playing';
}

export function turnPlayerOf(table: ShowdownTable): string {
  return table.seats[table.turnSeat];
}

export function handTotals(
  table: Pick<ShowdownTable, 'seats' | 'hands' | 'jokerRank'>
): Record<string, number> {
  return Object.fromEntries(
    table.seats.map((playerId) => [
      playerId,
      showdownHandTotal(table.hands[playerId] ?? [], table.jokerRank),
    ])
  );
}

function assertTurn(table: ShowdownTable, playerId: string) {
  if (table.reveal) throw illegal('ROUND_OVER', 'This round is already over.');
  if (turnPlayerOf(table) !== playerId) throw illegal('NOT_YOUR_TURN', 'It is not your turn.');
}

interface Piles {
  closedDeck: ShowdownCardCode[];
  openPile: ShowdownCardCode[];
}

interface Draw extends Piles {
  drawn: ShowdownCardCode[];
  reshuffled: boolean;
}

export function refillClosedDeck(
  piles: Piles,
  randomBelow: RandomBelow
): Piles & { reshuffled: boolean } {
  if (piles.closedDeck.length > 0 || piles.openPile.length <= 1)
    return { ...piles, reshuffled: false };
  const keptOpenCard = piles.openPile[piles.openPile.length - 1];
  return {
    closedDeck: fisherYatesShuffle(piles.openPile.slice(0, -1), randomBelow),
    openPile: [keptOpenCard],
    reshuffled: true,
  };
}

function drawFromClosed(piles: Piles, count: number, randomBelow: RandomBelow): Draw {
  let current: Piles = piles;
  let reshuffled = false;
  const drawn: ShowdownCardCode[] = [];
  for (let drawIndex = 0; drawIndex < count; drawIndex += 1) {
    const refilled = refillClosedDeck(current, randomBelow);
    reshuffled = reshuffled || refilled.reshuffled;
    if (refilled.closedDeck.length === 0) {
      current = refilled;
      break;
    }
    drawn.push(refilled.closedDeck[0]);
    current = { closedDeck: refilled.closedDeck.slice(1), openPile: refilled.openPile };
  }
  return { ...current, drawn, reshuffled };
}

function validatePick(pick: PickSource | null, matched: boolean, options: PickOptions) {
  const canPickAnything = options.open || options.closed;
  if (pick === null) {
    if (!matched && canPickAnything)
      throw illegal('PICK_REQUIRED', 'Pick the open card or a card from the closed deck.');
    return;
  }
  if (pick === 'open' && !options.open)
    throw illegal('OPEN_NOT_PICKABLE', 'The 7♥ can never be picked up.');
  if (pick === 'closed' && !options.closed)
    throw illegal('DECK_EMPTY', 'There are no cards left to draw.');
}

function withoutCards(hand: ShowdownCardCode[], removed: ShowdownCardCode[]): ShowdownCardCode[] {
  const removedSet = new Set(removed);
  return hand.filter((card) => !removedSet.has(card));
}

function lapSnapshotFor(table: ShowdownTable, lap: number): LapSnapshot {
  return {
    lap,
    moveCount: table.moveCount,
    handTotals: handTotals(table),
    cardCounts: Object.fromEntries(
      table.seats.map((playerId) => [playerId, table.hands[playerId]?.length ?? 0])
    ),
  };
}

export function completedLapTotalsOf(table: ShowdownTable, playerId: string): number[] {
  return table.lapSnapshots.map((snapshot) => snapshot.handTotals[playerId]);
}

export function lapTotalsWithFinal(
  table: ShowdownTable,
  finalTotals: Record<string, number>
): Record<string, number[]> {
  return Object.fromEntries(
    table.seats.map((playerId) => [
      playerId,
      [...completedLapTotalsOf(table, playerId), finalTotals[playerId]],
    ])
  );
}

function advanceTurn(table: ShowdownTable, steps: number): ShowdownTable {
  const seatCount = table.seats.length;
  const seatAdvances = table.seatAdvances + steps;
  const lap = 1 + Math.floor(seatAdvances / seatCount);
  const completedLaps: LapSnapshot[] = [];
  for (let completed = table.lap; completed < lap; completed += 1) {
    completedLaps.push(lapSnapshotFor(table, completed));
  }
  return {
    ...table,
    turnSeat: (table.turnSeat + steps) % seatCount,
    seatAdvances,
    lap,
    lapSnapshots: [...table.lapSnapshots, ...completedLaps],
  };
}

function baseEvent(table: ShowdownTable, playerId: string, kind: TableEvent['kind']): TableEvent {
  return {
    seq: table.log.length + 1,
    kind,
    playerId,
    lap: table.lap,
    discard: [],
    discardKind: null,
    matchedOpenCard: false,
    pick: null,
    pickedOpenCard: null,
    drawnCard: null,
    skippedPlayerId: null,
    pickTwoPlayerId: null,
    penaltyCards: [],
    reshuffled: false,
  };
}

export function applyPutDown(
  table: ShowdownTable,
  playerId: string,
  move: PutDownMove,
  randomBelow: RandomBelow
): ShowdownTable {
  assertTurn(table, playerId);
  const hand = table.hands[playerId] ?? [];
  if (!move.discard.every((card) => hand.includes(card))) {
    throw illegal('NOT_IN_HAND', 'You can only put down cards from your own hand.');
  }
  const discard = classifyDiscard(move.discard);
  if (!discard) throw illegal('INVALID_SET', 'Those cards cannot go down together.');

  const matched = discardMatchesOpenCard(discard, topOf(table.openPile));
  validatePick(move.pick, matched, pickOptions(table));

  let piles: Piles = { closedDeck: [...table.closedDeck], openPile: [...table.openPile] };
  let handAfter = withoutCards(hand, discard.cards);
  let pickedOpenCard: ShowdownCardCode | null = null;
  let drawnCard: ShowdownCardCode | null = null;
  let reshuffled = false;

  if (move.pick === 'open') {
    pickedOpenCard = piles.openPile[piles.openPile.length - 1];
    piles = { ...piles, openPile: piles.openPile.slice(0, -1) };
    handAfter = [...handAfter, pickedOpenCard];
  }
  if (move.pick === 'closed') {
    const draw = drawFromClosed(piles, 1, randomBelow);
    piles = draw;
    reshuffled = draw.reshuffled;
    drawnCard = draw.drawn[0] ?? null;
    if (drawnCard) handAfter = [...handAfter, drawnCard];
  }

  piles = { ...piles, openPile: [...piles.openPile, ...discard.cards] };
  const hands = { ...table.hands, [playerId]: handAfter };
  const topCard = topCardOf(discard);
  const nextPlayer = table.seats[(table.turnSeat + 1) % table.seats.length];
  let skippedPlayerId: string | null = null;
  let pickTwoPlayerId: string | null = null;
  let penaltyCards: ShowdownCardCode[] = [];

  if (isSevenOfHearts(topCard)) {
    const penalty = drawFromClosed(piles, PENALTY_DRAW_COUNT, randomBelow);
    piles = penalty;
    reshuffled = reshuffled || penalty.reshuffled;
    penaltyCards = penalty.drawn;
    pickTwoPlayerId = nextPlayer;
    hands[nextPlayer] = [...(hands[nextPlayer] ?? []), ...penaltyCards];
  } else if (isSkipCard(topCard)) {
    skippedPlayerId = nextPlayer;
  }

  const visibleSetSize = Math.min(discard.cards.length, piles.openPile.length);
  const event: TableEvent = {
    ...baseEvent(table, playerId, 'put-down'),
    discard: discard.cards,
    discardKind: discard.kind,
    matchedOpenCard: matched,
    pick: move.pick,
    pickedOpenCard,
    drawnCard,
    skippedPlayerId,
    pickTwoPlayerId,
    penaltyCards,
    reshuffled,
  };

  const played: ShowdownTable = {
    ...table,
    hands,
    closedDeck: piles.closedDeck,
    openPile: piles.openPile,
    topSet: piles.openPile.slice(-visibleSetSize),
    moveCount: table.moveCount + 1,
    reshuffles: table.reshuffles + (reshuffled ? 1 : 0),
    log: [...table.log, event],
  };
  return advanceTurn(played, skippedPlayerId || pickTwoPlayerId ? SKIPPING_STEPS : NORMAL_STEPS);
}

export interface ShowResult {
  correct: boolean;
  scores: Record<string, number>;
}

export function scoreShow(totals: Record<string, number>, showerId: string): ShowResult {
  const showerTotal = totals[showerId];
  const correct = Object.entries(totals).every(
    ([playerId, total]) => playerId === showerId || total > showerTotal
  );
  const scores = Object.fromEntries(
    Object.entries(totals).map(([playerId, total]) => {
      if (playerId !== showerId) return [playerId, total];
      return [playerId, correct ? 0 : total + WRONG_SHOW_PENALTY];
    })
  );
  return { correct, scores };
}

export function canShow(table: ShowdownTable | null, playerId: string): boolean {
  return !!table && !table.reveal && turnPlayerOf(table) === playerId;
}

export function applyShow(table: ShowdownTable, playerId: string): ShowdownTable {
  assertTurn(table, playerId);
  const totals = handTotals(table);
  const { correct, scores } = scoreShow(totals, playerId);
  const hands = Object.fromEntries(
    table.seats.map((seat) => [seat, [...(table.hands[seat] ?? [])]])
  );
  return {
    ...table,
    reveal: {
      showerId: playerId,
      correct,
      totals,
      scores,
      hands,
      lapTotals: lapTotalsWithFinal(table, totals),
    },
    log: [...table.log, baseEvent(table, playerId, 'show')],
  };
}

export interface RecordedRoundScore {
  playerId: string;
  value: number;
  wrongShow?: boolean;
}

export function roundScoresFromReveal(
  seats: string[],
  reveal: ShowdownReveal
): RecordedRoundScore[] {
  return seats.map((playerId) => {
    const isWrongShower = playerId === reveal.showerId && !reveal.correct;
    return {
      playerId,
      value: reveal.scores[playerId],
      ...(isWrongShower ? { wrongShow: true } : {}),
    };
  });
}

export function publicEvent(event: TableEvent): PublicTableEvent {
  const { drawnCard, penaltyCards, ...shared } = event;
  return { ...shared, penaltyCardCount: penaltyCards.length };
}

export function tableViewForPlayer(
  table: ShowdownTable,
  viewerId: string | null
): OnlineTableView {
  const lastEvent = topOf(table.log);
  const viewerHand = viewerId === null ? undefined : table.hands[viewerId];
  return {
    round: table.round,
    dealNumber: table.dealNumber,
    decks: table.decks,
    seats: table.seats.map((playerId) => ({
      playerId,
      cardCount: table.hands[playerId]?.length ?? 0,
    })),
    firstPlayerId: table.seats[table.firstSeat],
    turnPlayerId: table.reveal ? null : turnPlayerOf(table),
    lap: table.lap,
    moveCount: table.moveCount,
    jokerCard: table.jokerCard,
    jokerRank: table.jokerRank,
    openCard: topOf(table.openPile),
    topSet: [...table.topSet],
    openPileCount: table.openPile.length,
    closedCount: table.closedDeck.length,
    canPickOpen: canPickUpOpenCard(topOf(table.openPile)),
    lastEvent: lastEvent ? publicEvent(lastEvent) : null,
    myHand: viewerHand ? [...viewerHand] : null,
    canShow: viewerId !== null && canShow(table, viewerId),
    reveal: table.reveal,
  };
}

export type OnlineSpectatorTableView = OnlineTableView & {
  allHands: Record<string, ShowdownCardCode[]>;
};

export function tableViewForSpectator(table: ShowdownTable): OnlineSpectatorTableView {
  return {
    ...tableViewForPlayer(table, null),
    allHands: Object.fromEntries(
      table.seats.map((playerId) => [playerId, [...(table.hands[playerId] ?? [])]])
    ),
  };
}

export function viewForPlayer(snapshot: OnlineGameSnapshot, viewerId: string): OnlineShowdownView {
  const { table } = snapshot;
  const phase = phaseOf(table);
  const roundRecorded = snapshot.roundRecorded ?? false;
  if (!table) return { version: snapshot.version, phase, roundRecorded, table: null };
  return {
    version: snapshot.version,
    phase,
    roundRecorded,
    table: tableViewForPlayer(table, viewerId),
  };
}
