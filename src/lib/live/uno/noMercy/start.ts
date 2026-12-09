import type { LiveRoundStart } from '../../engine';
import { fisherYatesShuffle } from '@/lib/cards/shuffle';
import { parseUnoCard } from '../core/cards';
import { illegal } from '../core/table';
import { buildNoMercyDeck } from './deck';
import { NO_MERCY_HAND_SIZE } from './rules';
import type { NoMercyTable } from './types';

const NOT_ENOUGH_CARDS_MESSAGE = 'The deck has too few cards for this many players.';
const FIRST_SEAT = 0;
const FIRST_DIRECTION = 1;

function dealHands(seats: string[], dealt: string[]): Record<string, string[]> {
  return Object.fromEntries(
    seats.map((playerId, seat) => [
      playerId,
      dealt.filter((_, position) => position % seats.length === seat),
    ])
  );
}

export function startNoMercyRound(input: LiveRoundStart): NoMercyTable {
  const deck = input.deckOrder
    ? [...input.deckOrder]
    : fisherYatesShuffle(buildNoMercyDeck(), input.randomBelow);
  const dealCount = NO_MERCY_HAND_SIZE * input.seats.length;
  if (deck.length < dealCount + 1) throw illegal('NOT_ENOUGH_CARDS', NOT_ENOUGH_CARDS_MESSAGE);
  const remaining = deck.slice(dealCount);
  const openIndex = remaining.findIndex((code) => parseUnoCard(code)?.kind === 'number');
  if (openIndex < 0) throw illegal('NO_OPENING_CARD', 'The deck holds no number card to open with.');
  const open = parseUnoCard(remaining[openIndex]);
  if (!open) throw illegal('INVALID_CARD', 'The deck holds an unknown card.');
  const ignoredActions = remaining.slice(0, openIndex);
  return {
    round: input.round,
    dealNumber: input.dealNumber,
    seats: input.seats,
    hands: dealHands(input.seats, deck.slice(0, dealCount)),
    drawPile: [...remaining.slice(openIndex + 1), ...ignoredActions],
    discardPile: [remaining[openIndex]],
    activeColour: open.colour,
    direction: FIRST_DIRECTION,
    turnSeat: FIRST_SEAT,
    colourChoice: null,
    penalty: null,
    drawn: null,
    unoCalled: [],
    caughtWindow: null,
    winnerId: null,
    moveCount: 0,
    lastEvent: null,
    eliminated: {},
    setAside: [],
  };
}
