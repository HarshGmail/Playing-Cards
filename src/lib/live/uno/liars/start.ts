import { fisherYatesShuffle, type RandomBelow } from '@/lib/cards/shuffle';
import type { LiveRoundStart } from '../../engine';
import { insertAt } from '../core/piles';
import { illegal } from '../core/table';
import { faceCardOf, isNumberFace, plainCodeOf } from './cards';
import { buildLiarsDeck, LIARS_HAND_SIZE } from './deck';
import type { LiarsTable } from './types';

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

function turnUpOpeningNumber(
  remaining: string[],
  randomBelow: RandomBelow
): { open: string; rest: string[] } {
  const [top, ...others] = remaining;
  if (isNumberFace(top)) return { open: top, rest: others };
  const putBackAt = randomBelow(others.length + 1);
  return turnUpOpeningNumber(insertAt(others, putBackAt, top), randomBelow);
}

export function startLiarsRound(input: LiveRoundStart): LiarsTable {
  const deck = input.deckOrder
    ? [...input.deckOrder]
    : fisherYatesShuffle(buildLiarsDeck(), input.randomBelow);
  const dealCount = LIARS_HAND_SIZE * input.seats.length;
  if (deck.length < dealCount + 1) throw illegal('NOT_ENOUGH_CARDS', NOT_ENOUGH_CARDS_MESSAGE);
  const { open, rest } = turnUpOpeningNumber(deck.slice(dealCount), input.randomBelow);
  const openCard = faceCardOf(open);
  if (!openCard) throw illegal('INVALID_CARD', 'The deck holds an unknown card.');
  return {
    round: input.round,
    dealNumber: input.dealNumber,
    seats: input.seats,
    hands: dealHands(input.seats, deck.slice(0, dealCount)),
    drawPile: rest,
    discardPile: [open],
    activeColour: openCard.colour,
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
    openFace: plainCodeOf(open),
    openHidden: false,
    claim: null,
    wildChallenge: null,
    winnerIds: [],
    reveal: null,
  };
}
