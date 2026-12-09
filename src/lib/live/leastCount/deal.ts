import { parseShowdownCard, type ShowdownCardCode } from '@/lib/cards/showdownCards';
import { fisherYatesShuffle } from '@/lib/cards/shuffle';
import { dealOrderFor, firstSeatForRound } from '@/lib/domain/onlineShowdown';
import { IllegalLiveActionError, type LiveRoundStart } from '../engine';
import { cardsDealtFor, MAX_PLAYERS, MIN_PLAYERS, shoeFor } from './rules';
import type { LeastCountTable } from './table';

function assertSeatCount(seatCount: number) {
  if (seatCount < MIN_PLAYERS) {
    throw new IllegalLiveActionError('NOT_ENOUGH_PLAYERS', 'A round needs at least two players.');
  }
  if (seatCount > MAX_PLAYERS) {
    throw new IllegalLiveActionError(
      'TOO_MANY_PLAYERS',
      `Least Count plays with up to ${MAX_PLAYERS} players.`
    );
  }
}

function dealHands(
  deck: readonly ShowdownCardCode[],
  dealOrder: readonly string[]
): Record<string, ShowdownCardCode[]> {
  const hands: Record<string, ShowdownCardCode[]> = Object.fromEntries(
    dealOrder.map((playerId) => [playerId, [] as ShowdownCardCode[]])
  );
  const dealtCount = cardsDealtFor(dealOrder.length);
  for (let index = 0; index < dealtCount; index += 1) {
    hands[dealOrder[index % dealOrder.length]].push(deck[index]);
  }
  return hands;
}

export function startLeastCountRound({
  round,
  dealNumber,
  seats,
  randomBelow,
  deckOrder,
}: LiveRoundStart): LeastCountTable {
  assertSeatCount(seats.length);
  const deck = deckOrder ? [...deckOrder] : fisherYatesShuffle(shoeFor(), randomBelow);
  const firstSeat = firstSeatForRound(round, seats.length);
  const openCardIndex = cardsDealtFor(seats.length);
  const tipluIndex = openCardIndex + 1;
  const tiplu = deck[tipluIndex];
  return {
    round,
    dealNumber,
    seats: [...seats],
    firstSeat,
    turnSeat: firstSeat,
    stage: 'draw',
    hands: dealHands(deck, dealOrderFor(seats, firstSeat)),
    laidRuns: {},
    closedDeck: deck.slice(tipluIndex + 1),
    openPile: [deck[openCardIndex]],
    tiplu,
    tipluRank: parseShowdownCard(tiplu).rank as LeastCountTable['tipluRank'],
    tipluSeenBy: [],
    moveCount: 0,
    reshuffles: 0,
    lastEvent: null,
    reveal: null,
  };
}
