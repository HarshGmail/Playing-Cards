import { fisherYatesShuffle } from '@/lib/cards/shuffle';
import type { LiveRoundStart } from '../../engine';
import { parseUnoCard, unoCardCode, type UnoCard } from './cards';
import { drawCards, insertAt } from './piles';
import { advanceTurn, handOf, illegal, withHand } from './table';
import type { UnoTable, UnoVariantRules } from './types';

const NOT_ENOUGH_CARDS_MESSAGE = 'The deck has too few cards for this many players.';
const FIRST_SEAT = 0;
const FIRST_DIRECTION = 1;
const OPENING_DRAW_TWO_COUNT = 2;
const OPENING_SKIP_STEPS = 1;

function dealHands(seats: string[], dealt: string[]): Record<string, string[]> {
  return Object.fromEntries(
    seats.map((playerId, seat) => [
      playerId,
      dealt.filter((_, position) => position % seats.length === seat),
    ])
  );
}

function turnUpOpeningCard(
  remaining: string[],
  randomBelow: LiveRoundStart['randomBelow']
): { open: string; rest: string[] } {
  const [top, ...others] = remaining;
  if (parseUnoCard(top)?.kind !== 'wild-draw-four') return { open: top, rest: others };
  const putBackAt = randomBelow(others.length + 1);
  return turnUpOpeningCard(insertAt(others, putBackAt, top), randomBelow);
}

function openingTable(
  input: LiveRoundStart,
  hands: Record<string, string[]>,
  open: UnoCard,
  rest: string[]
): UnoTable {
  return {
    round: input.round,
    dealNumber: input.dealNumber,
    seats: input.seats,
    hands,
    drawPile: rest,
    discardPile: [unoCardCode(open)],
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
  };
}

function applyOpeningCard(
  table: UnoTable,
  card: UnoCard,
  input: LiveRoundStart
): UnoTable {
  const firstPlayer = table.seats[FIRST_SEAT];
  if (card.kind === 'draw-two') {
    const { drawn, piles } = drawCards(table, firstPlayer, OPENING_DRAW_TWO_COUNT, input.randomBelow);
    const hand = [...handOf(table, firstPlayer), ...drawn];
    const drawnTable = {
      ...withHand(table, firstPlayer, hand),
      drawPile: piles.drawPile,
      discardPile: piles.discardPile,
    };
    return advanceTurn(drawnTable, OPENING_SKIP_STEPS);
  }
  if (card.kind === 'reverse') {
    return { ...table, direction: -1, turnSeat: table.seats.length - 1 };
  }
  if (card.kind === 'skip') return advanceTurn(table, OPENING_SKIP_STEPS);
  if (card.kind === 'wild') return { ...table, activeColour: null, colourChoice: firstPlayer };
  return table;
}

export function startUnoRound(rules: UnoVariantRules, input: LiveRoundStart): UnoTable {
  const deck = input.deckOrder
    ? [...input.deckOrder]
    : fisherYatesShuffle(rules.buildDeck(), input.randomBelow);
  const dealCount = rules.handSize * input.seats.length;
  if (deck.length < dealCount + 1) throw illegal('NOT_ENOUGH_CARDS', NOT_ENOUGH_CARDS_MESSAGE);
  const { open, rest } = turnUpOpeningCard(deck.slice(dealCount), input.randomBelow);
  const openCard = parseUnoCard(open);
  if (!openCard) throw illegal('INVALID_CARD', 'The deck holds an unknown card.');
  const base = openingTable(input, dealHands(input.seats, deck.slice(0, dealCount)), openCard, rest);
  return applyOpeningCard(base, openCard, input);
}
