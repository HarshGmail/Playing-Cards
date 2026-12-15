import { compactCardTotal, expandCompactCards, toCompactCard } from '@/lib/cards/compactCards';
import {
  HAND_SIZE,
  isSkipCard,
  showdownCardLabel,
  showdownCardPoints,
  showdownHandTotal,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import {
  canPickUpOpenCard,
  classifyDiscard,
  discardMatchesOpenCard,
  type Discard,
} from './onlineShowdown';
import {
  parseMove,
  replayRound,
  type MovePick,
  type ParsedMove,
  type ReplayedMoveState,
} from './onlineShowdownHistory';

export const BEST_MOVE_TOLERANCE = 0.5;

const DISCARD_SIZES = [1, 2, 3];
const PAIR_SIZE = 2;
const SET_SIZE = 3;
const CARD_FACE_LENGTH = 2;
const SKIPPING_STEPS = 2;
const NORMAL_STEPS = 1;
const FIRST_LAP = 1;
const PERCENT = 100;
const NO_PICK_POINTS = 0;
const SHOW_PICK = 'show';
const SHOWN_OUTCOME = 'show';
const DECK_SEPARATOR = '.';

export type PutDownPick = Exclude<MovePick, typeof SHOW_PICK>;

export interface MoveQualityPlayer {
  userId: string;
  seat: number;
  initialHand: string;
}

export interface MoveQualityRound {
  deckOrder: string;
  jokerRank: string;
  firstOpenCard: string;
  players: MoveQualityPlayer[];
  moves?: string[];
}

export interface AnalysableRound extends MoveQualityRound {
  moves: string[];
}

export interface MatchMoveQualityRound extends MoveQualityRound {
  outcome: 'show' | 'cancelled';
  players: Array<MoveQualityPlayer & { score: number | null }>;
  show: { userId: string; correct: boolean } | null;
}

export interface IdealShowOpportunity {
  seat: number;
  userId: string;
  lap: number;
  turnIndex: number;
  total: number;
}

export interface ShowOpportunity extends IdealShowOpportunity {
  showed: boolean;
  lowestOtherTotal: number;
}

export interface SeatIdealShow {
  seat: number;
  userId: string;
  firstOpportunity: IdealShowOpportunity | null;
  missedWinningShows: number;
}

export interface IdealShowAnalysis {
  winner: IdealShowOpportunity | null;
  seats: SeatIdealShow[];
}

export interface MoveTally {
  turns: number;
  bestMoves: number;
  regretTotal: number;
  closedDraws: number;
  luckTotal: number;
  missedWinningShows: number;
}

export interface MoveRates {
  bestMovePct: number | null;
  avgRegret: number | null;
  luck: number | null;
}

export interface SeatMoveQuality extends MoveTally, MoveRates {
  seat: number;
  userId: string;
}

export interface TurnMoveQuality {
  turnIndex: number;
  seat: number;
  lap: number;
  regret: number;
  isBestMove: boolean;
  bestDescription: string;
  hindsightBestTotal: number | null;
}

export interface RoundMoveQuality {
  seats: SeatMoveQuality[];
  turns: TurnMoveQuality[];
  ideal: IdealShowAnalysis;
}

export interface PlayerMoveQuality extends MoveTally, MoveRates {
  userId: string;
  rounds: number;
  idealShowWins: number;
  roundsWon: number;
  wrongShows: number;
}

interface TurnRecord {
  turnIndex: number;
  lap: number;
  state: ReplayedMoveState;
  move: ParsedMove;
  seatTotalsBefore: number[];
}

export interface MoveOption {
  discard: string[];
  pick: PutDownPick;
}

interface TurnContext {
  openCard: string;
  heldTotal: number;
  unknownPoints: number;
  drawnPoints: number | null;
  jokerRank: ShowdownRank;
}

export interface OptionValue {
  option: MoveOption;
  expectedTotal: number;
  hindsightTotal: number | null;
}

interface PutDownValuation {
  turn: TurnRecord;
  openCard: string;
  played: OptionValue;
  best: OptionValue;
  regret: number;
}

function jokerRankOf(round: MoveQualityRound): ShowdownRank {
  return round.jokerRank as ShowdownRank;
}

function jokerCardOf(round: MoveQualityRound): string {
  return expandCompactCards(round.deckOrder)[HAND_SIZE * round.players.length];
}

function playerAtSeat(round: MoveQualityRound, seat: number): MoveQualityPlayer {
  const player = round.players.find((candidate) => candidate.seat === seat);
  if (!player) throw new Error(`No player sits in seat ${seat}`);
  return player;
}

function initialSeatTotals(round: MoveQualityRound): number[] {
  return round.players.map((_, seat) =>
    compactCardTotal(playerAtSeat(round, seat).initialHand, jokerRankOf(round))
  );
}

function lapAt(seatAdvances: number, seatCount: number): number {
  return FIRST_LAP + Math.floor(seatAdvances / seatCount);
}

function lastCardOf(compact: string): string | null {
  const cards = expandCompactCards(compact);
  return cards.length > 0 ? cards[cards.length - 1] : null;
}

function stepsTakenBy(move: ParsedMove): number {
  const topCard = lastCardOf(move.down);
  const skipsNextSeat = topCard !== null && isSkipCard(topCard);
  return move.penalty !== null || skipsNextSeat ? SKIPPING_STEPS : NORMAL_STEPS;
}

function walkTurns(round: MoveQualityRound, moves: string[]): TurnRecord[] {
  const states = replayRound({
    players: round.players,
    moves,
    firstOpenCard: round.firstOpenCard,
    jokerRank: round.jokerRank,
  });
  const seatCount = round.players.length;
  const seatTotals = initialSeatTotals(round);
  let seatAdvances = 0;
  return states.map((state, turnIndex) => {
    const move = parseMove(moves[turnIndex]);
    const turn: TurnRecord = {
      turnIndex,
      lap: lapAt(seatAdvances, seatCount),
      state,
      move,
      seatTotalsBefore: [...seatTotals],
    };
    seatAdvances += stepsTakenBy(move);
    seatTotals[state.seat] = state.total;
    if (move.penalty) {
      seatTotals[move.penalty.seat] += compactCardTotal(move.penalty.cards, jokerRankOf(round));
    }
    return turn;
  });
}

function isStrictlyLowest(totals: number[], seat: number): boolean {
  return totals.every((total, otherSeat) => otherSeat === seat || totals[seat] < total);
}

function opportunityOf(round: MoveQualityRound, turn: TurnRecord): IdealShowOpportunity {
  const { seat } = turn.state;
  return {
    seat,
    userId: playerAtSeat(round, seat).userId,
    lap: turn.lap,
    turnIndex: turn.turnIndex,
    total: turn.seatTotalsBefore[seat],
  };
}

function earliestOpportunity(seats: SeatIdealShow[]): IdealShowOpportunity | null {
  return seats.reduce<IdealShowOpportunity | null>((earliest, entry) => {
    const candidate = entry.firstOpportunity;
    if (candidate === null) return earliest;
    return earliest === null || candidate.turnIndex < earliest.turnIndex ? candidate : earliest;
  }, null);
}

function lowestOtherTotal(totals: number[], seat: number): number {
  return Math.min(...totals.filter((_, otherSeat) => otherSeat !== seat));
}

export function showOpportunities(round: AnalysableRound): ShowOpportunity[] {
  return walkTurns(round, round.moves)
    .filter((turn) => isStrictlyLowest(turn.seatTotalsBefore, turn.state.seat))
    .map((turn) => ({
      ...opportunityOf(round, turn),
      showed: turn.move.pick === SHOW_PICK,
      lowestOtherTotal: lowestOtherTotal(turn.seatTotalsBefore, turn.state.seat),
    }));
}

function idealOpportunityOf({
  seat,
  userId,
  lap,
  turnIndex,
  total,
}: ShowOpportunity): IdealShowOpportunity {
  return { seat, userId, lap, turnIndex, total };
}

export function idealShows(round: AnalysableRound): IdealShowAnalysis {
  const opportunities = showOpportunities(round);
  const seats = round.players.map((player) => {
    const seatOpportunities = opportunities.filter((entry) => entry.seat === player.seat);
    const first = seatOpportunities[0];
    return {
      seat: player.seat,
      userId: player.userId,
      firstOpportunity: first ? idealOpportunityOf(first) : null,
      missedWinningShows: seatOpportunities.filter((entry) => !entry.showed).length,
    };
  });
  return { winner: earliestOpportunity(seats), seats };
}

function combinationsOf<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, index) =>
    combinationsOf(items.slice(index + 1), size - 1).map((rest) => [item, ...rest])
  );
}

function mayFormDiscard(indexedCards: string[]): boolean {
  if (indexedCards.length === 1) return true;
  const faces = indexedCards.map((card) => card.slice(0, CARD_FACE_LENGTH));
  if (indexedCards.length === PAIR_SIZE) return faces[0] === faces[1];
  if (indexedCards.length !== SET_SIZE) return false;
  const ranks = faces.map((face) => face[0]);
  const suits = faces.map((face) => face[1]);
  return ranks.every((rank) => rank === ranks[0]) || suits.every((suit) => suit === suits[0]);
}

function legalDiscardsOf(heldCards: string[]): Discard[] {
  const indexedCards = heldCards.map((card, index) => `${card}${DECK_SEPARATOR}${index}`);
  return DISCARD_SIZES.flatMap((size) => combinationsOf(indexedCards, size))
    .filter(mayFormDiscard)
    .map((cards) => classifyDiscard(cards))
    .filter((discard): discard is Discard => discard !== null);
}

function optionsForDiscard(discard: Discard, openCard: string): MoveOption[] {
  const picks: PutDownPick[] = [];
  if (discardMatchesOpenCard(discard, openCard)) picks.push('none');
  if (canPickUpOpenCard(openCard)) picks.push('open');
  picks.push('closed');
  const discarded = discard.cards.map(toCompactCard);
  return picks.map((pick) => ({ discard: discarded, pick }));
}

function legalOptionsFor(heldCards: string[], openCard: string): MoveOption[] {
  return legalDiscardsOf(heldCards).flatMap((discard) => optionsForDiscard(discard, openCard));
}

export function expectedOptionValues(
  heldCards: string[],
  openCard: string,
  unknownPoints: number,
  jokerRank: ShowdownRank,
  options: MoveOption[] = legalOptionsFor(heldCards, openCard)
): OptionValue[] {
  const context: TurnContext = {
    openCard,
    heldTotal: showdownHandTotal(heldCards, jokerRank),
    unknownPoints,
    drawnPoints: null,
    jokerRank,
  };
  return options.map((option) => ({
    option,
    expectedTotal: totalAfter(option, context, unknownPoints),
    hindsightTotal: null,
  }));
}

export function legalMoveOptions(heldCards: string[], openCard: string): MoveOption[] {
  return legalOptionsFor(heldCards, openCard);
}

function pickPointsOf(pick: PutDownPick, context: TurnContext, closedDrawPoints: number): number {
  if (pick === 'open') return showdownCardPoints(context.openCard, context.jokerRank);
  if (pick === 'closed') return closedDrawPoints;
  return NO_PICK_POINTS;
}

function totalAfter(option: MoveOption, context: TurnContext, closedDrawPoints: number): number {
  const remainingTotal =
    context.heldTotal - compactCardTotal(option.discard.join(''), context.jokerRank);
  return remainingTotal + pickPointsOf(option.pick, context, closedDrawPoints);
}

function hindsightTotalOf(option: MoveOption, context: TurnContext): number | null {
  if (option.pick !== 'closed') return totalAfter(option, context, NO_PICK_POINTS);
  return context.drawnPoints === null ? null : totalAfter(option, context, context.drawnPoints);
}

function valueOf(option: MoveOption, context: TurnContext): OptionValue {
  return {
    option,
    expectedTotal: totalAfter(option, context, context.unknownPoints),
    hindsightTotal: hindsightTotalOf(option, context),
  };
}

export function lowestOf(values: OptionValue[]): OptionValue {
  return values.reduce((lowest, value) =>
    value.expectedTotal < lowest.expectedTotal ? value : lowest
  );
}

function drawnPointsOf(turn: TurnRecord, jokerRank: ShowdownRank): number | null {
  if (turn.move.pick !== 'closed' || turn.state.got === null) return null;
  return showdownCardPoints(turn.state.got, jokerRank);
}

function requireOpenCard(turn: TurnRecord): string {
  if (turn.state.open === null) throw new Error(`Turn ${turn.turnIndex} has no open card`);
  return turn.state.open;
}

function valuePutDown(
  turn: TurnRecord,
  played: MoveOption,
  unknownPoints: number,
  jokerRank: ShowdownRank
): PutDownValuation {
  const openCard = requireOpenCard(turn);
  const context: TurnContext = {
    openCard,
    heldTotal: compactCardTotal(turn.state.held, jokerRank),
    unknownPoints,
    drawnPoints: drawnPointsOf(turn, jokerRank),
    jokerRank,
  };
  const playedValue = valueOf(played, context);
  const best = lowestOf(
    legalOptionsFor(expandCompactCards(turn.state.held), openCard).map((option) =>
      valueOf(option, context)
    )
  );
  return {
    turn,
    openCard,
    played: playedValue,
    best,
    regret: playedValue.expectedTotal - best.expectedTotal,
  };
}

function removeFirstCopy(cards: string[], card: string): string[] {
  const index = cards.indexOf(card);
  return index < 0 ? cards : [...cards.slice(0, index), ...cards.slice(index + 1)];
}

function withoutCards(cards: string[], removed: string[]): string[] {
  return removed.reduce(removeFirstCopy, cards);
}

function unknownCardPoints(deck: string[], seenCards: string[], jokerRank: ShowdownRank): number {
  const unknownCards = withoutCards(deck, seenCards);
  if (unknownCards.length === 0) return NO_PICK_POINTS;
  return showdownHandTotal(unknownCards, jokerRank) / unknownCards.length;
}

function putDownValuations(round: AnalysableRound): PutDownValuation[] {
  const jokerRank = jokerRankOf(round);
  const deck = expandCompactCards(round.deckOrder);
  const jokerCard = jokerCardOf(round);
  const faceUpCards = [round.firstOpenCard];
  const valuations: PutDownValuation[] = [];
  for (const turn of walkTurns(round, round.moves)) {
    const { pick } = turn.move;
    const heldCards = expandCompactCards(turn.state.held);
    if (pick !== SHOW_PICK) {
      const seenCards = [...heldCards, jokerCard, ...withoutCards(faceUpCards, heldCards)];
      const played: MoveOption = { discard: expandCompactCards(turn.move.down), pick };
      valuations.push(
        valuePutDown(turn, played, unknownCardPoints(deck, seenCards, jokerRank), jokerRank)
      );
    }
    faceUpCards.push(...expandCompactCards(turn.move.down));
  }
  return valuations;
}

function describePick(pick: PutDownPick, openCard: string): string {
  if (pick === 'open') return `take ${showdownCardLabel(openCard)} from the open pile`;
  if (pick === 'closed') return 'draw from deck';
  return 'no pick-up';
}

function describeOption(option: MoveOption, openCard: string): string {
  const discarded = option.discard.map((card) => showdownCardLabel(card)).join(' ');
  return `Put down ${discarded}, ${describePick(option.pick, openCard)}`;
}

function isBestMove(regret: number): boolean {
  return regret <= BEST_MOVE_TOLERANCE;
}

function addTallies(first: MoveTally, second: MoveTally): MoveTally {
  return {
    turns: first.turns + second.turns,
    bestMoves: first.bestMoves + second.bestMoves,
    regretTotal: first.regretTotal + second.regretTotal,
    closedDraws: first.closedDraws + second.closedDraws,
    luckTotal: first.luckTotal + second.luckTotal,
    missedWinningShows: first.missedWinningShows + second.missedWinningShows,
  };
}

const EMPTY_TALLY: MoveTally = {
  turns: 0,
  bestMoves: 0,
  regretTotal: 0,
  closedDraws: 0,
  luckTotal: 0,
  missedWinningShows: 0,
};

function tallyOf(valuation: PutDownValuation): MoveTally {
  const drewFromDeck = valuation.played.option.pick === 'closed';
  return {
    turns: 1,
    bestMoves: isBestMove(valuation.regret) ? 1 : 0,
    regretTotal: valuation.regret,
    closedDraws: drewFromDeck ? 1 : 0,
    luckTotal: drewFromDeck ? valuation.played.expectedTotal - valuation.turn.state.total : 0,
    missedWinningShows: 0,
  };
}

function ratioOf(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

function ratesOf(tally: MoveTally): MoveRates {
  return {
    bestMovePct: ratioOf(tally.bestMoves * PERCENT, tally.turns),
    avgRegret: ratioOf(tally.regretTotal, tally.turns),
    luck: ratioOf(tally.luckTotal, tally.closedDraws),
  };
}

function turnQualityOf(valuation: PutDownValuation): TurnMoveQuality {
  return {
    turnIndex: valuation.turn.turnIndex,
    seat: valuation.turn.state.seat,
    lap: valuation.turn.lap,
    regret: valuation.regret,
    isBestMove: isBestMove(valuation.regret),
    bestDescription: describeOption(valuation.best.option, valuation.openCard),
    hindsightBestTotal: valuation.best.hindsightTotal,
  };
}

export function analysableRoundOf(round: MoveQualityRound): AnalysableRound | null {
  return round.moves ? { ...round, moves: round.moves } : null;
}

export function moveQualityForRound(round: MoveQualityRound): RoundMoveQuality | null {
  const analysable = analysableRoundOf(round);
  if (analysable === null) return null;
  const ideal = idealShows(analysable);
  const valuations = putDownValuations(analysable);
  const seats = ideal.seats.map((idealSeat) => {
    const seatValuations = valuations.filter(
      (valuation) => valuation.turn.state.seat === idealSeat.seat
    );
    const playedTally = seatValuations.map(tallyOf).reduce(addTallies, EMPTY_TALLY);
    const tally = { ...playedTally, missedWinningShows: idealSeat.missedWinningShows };
    return { seat: idealSeat.seat, userId: idealSeat.userId, ...tally, ...ratesOf(tally) };
  });
  return { seats, turns: valuations.map(turnQualityOf), ideal };
}

interface PlayerTotals {
  tally: MoveTally;
  rounds: number;
  idealShowWins: number;
  roundsWon: number;
  wrongShows: number;
}

const EMPTY_PLAYER_TOTALS: PlayerTotals = {
  tally: EMPTY_TALLY,
  rounds: 0,
  idealShowWins: 0,
  roundsWon: 0,
  wrongShows: 0,
};

function lowestScoreUserIds(round: MatchMoveQualityRound): string[] {
  if (round.outcome !== SHOWN_OUTCOME) return [];
  const scored = round.players.flatMap((player) =>
    player.score === null ? [] : [{ userId: player.userId, score: player.score }]
  );
  if (scored.length === 0) return [];
  const lowest = Math.min(...scored.map((entry) => entry.score));
  return scored.filter((entry) => entry.score === lowest).map((entry) => entry.userId);
}

function wrongShowerUserIds(round: MatchMoveQualityRound): string[] {
  return round.show !== null && !round.show.correct ? [round.show.userId] : [];
}

function updatePlayerTotals(
  totals: Map<string, PlayerTotals>,
  userId: string,
  update: (current: PlayerTotals) => PlayerTotals
): void {
  totals.set(userId, update(totals.get(userId) ?? EMPTY_PLAYER_TOTALS));
}

export function matchMoveQuality(rounds: MatchMoveQualityRound[]): PlayerMoveQuality[] {
  const totals = new Map<string, PlayerTotals>();
  for (const round of rounds) {
    const quality = moveQualityForRound(round);
    if (quality !== null) {
      for (const seat of quality.seats) {
        const wonIdeal = quality.ideal.winner?.userId === seat.userId;
        updatePlayerTotals(totals, seat.userId, (current) => ({
          ...current,
          tally: addTallies(current.tally, seat),
          rounds: current.rounds + 1,
          idealShowWins: current.idealShowWins + (wonIdeal ? 1 : 0),
        }));
      }
    }
    for (const userId of lowestScoreUserIds(round)) {
      updatePlayerTotals(totals, userId, (current) => ({
        ...current,
        roundsWon: current.roundsWon + 1,
      }));
    }
    for (const userId of wrongShowerUserIds(round)) {
      updatePlayerTotals(totals, userId, (current) => ({
        ...current,
        wrongShows: current.wrongShows + 1,
      }));
    }
  }
  return [...totals.entries()].map(([userId, entry]) => ({
    userId,
    rounds: entry.rounds,
    idealShowWins: entry.idealShowWins,
    roundsWon: entry.roundsWon,
    wrongShows: entry.wrongShows,
    ...entry.tally,
    ...ratesOf(entry.tally),
  }));
}
