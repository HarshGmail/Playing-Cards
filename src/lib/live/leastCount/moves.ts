import { z } from 'zod';
import { PURE_RUN_SIZE } from '@/lib/cards/card';
import type { ShowdownCardCode } from '@/lib/cards/showdownCards';
import type { RandomBelow } from '@/lib/cards/shuffle';
import { cardCodeSchema } from '@/lib/schemas/onlineShowdown';
import { IllegalLiveActionError } from '../engine';
import {
  canDeclare,
  drawableDeck,
  handsWith,
  isClosedDrawAvailable,
  isPureRunCodes,
  laidRunOf,
  mustLayRun,
  nextSeatOf,
  removeCard,
  removeCards,
  topCard,
  turnPlayerOf,
} from './rules';
import { buildReveal } from './scoring';
import type { DrawSource, LeastCountEvent, LeastCountTable, TurnStage } from './table';

export const leastCountMoveSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('draw'), from: z.enum(['open', 'closed']) }),
  z.object({ type: z.literal('lay-run'), cards: z.array(cardCodeSchema).length(PURE_RUN_SIZE) }),
  z.object({ type: z.literal('discard'), card: cardCodeSchema }),
  z.object({ type: z.literal('show') }),
]);

export type LeastCountMove = z.infer<typeof leastCountMoveSchema>;

type EventDetails = Partial<Omit<LeastCountEvent, 'seq' | 'kind' | 'playerId'>>;

function illegal(code: string, message: string): IllegalLiveActionError {
  return new IllegalLiveActionError(code, message);
}

function assertTurn(table: LeastCountTable, playerId: string) {
  if (table.reveal) throw illegal('ROUND_OVER', 'This round is already over.');
  if (turnPlayerOf(table) !== playerId) throw illegal('NOT_YOUR_TURN', 'It is not your turn.');
}

function assertStage(table: LeastCountTable, stage: TurnStage) {
  if (table.stage === stage) return;
  if (stage === 'discard') throw illegal('DRAW_FIRST', 'Draw a card first.');
  throw illegal(
    'ALREADY_DRAWN',
    'You have already drawn this turn. Lay a run if you can, then discard.'
  );
}

function eventFor(
  table: LeastCountTable,
  playerId: string,
  kind: LeastCountEvent['kind'],
  details: EventDetails = {}
): LeastCountEvent {
  return {
    seq: table.moveCount + 1,
    kind,
    playerId,
    drawnFrom: null,
    pickedOpenCard: null,
    laidRun: null,
    discarded: null,
    revealedTiplu: false,
    reshuffled: false,
    ...details,
  };
}

function progress(table: LeastCountTable, updates: Partial<LeastCountTable>): LeastCountTable {
  return { ...table, ...updates, moveCount: table.moveCount + 1 };
}

function drawFromOpen(table: LeastCountTable, playerId: string): LeastCountTable {
  const openCard = topCard(table.openPile);
  if (!openCard) throw illegal('OPEN_EMPTY', 'There is no open card to take.');
  return progress(table, {
    stage: 'discard',
    openPile: table.openPile.slice(0, -1),
    hands: handsWith(table.hands, playerId, [...table.hands[playerId], openCard]),
    lastEvent: eventFor(table, playerId, 'draw', { drawnFrom: 'open', pickedOpenCard: openCard }),
  });
}

function drawFromClosed(
  table: LeastCountTable,
  playerId: string,
  randomBelow: RandomBelow
): LeastCountTable {
  const piles = drawableDeck(table, randomBelow);
  const [drawnCard, ...remainingDeck] = piles.closedDeck;
  if (drawnCard === undefined) throw illegal('DECK_EMPTY', 'There are no cards left to draw.');
  return progress(table, {
    stage: 'discard',
    closedDeck: remainingDeck,
    openPile: piles.openPile,
    reshuffles: table.reshuffles + (piles.reshuffled ? 1 : 0),
    hands: handsWith(table.hands, playerId, [...table.hands[playerId], drawnCard]),
    lastEvent: eventFor(table, playerId, 'draw', {
      drawnFrom: 'closed',
      reshuffled: piles.reshuffled,
    }),
  });
}

function drawCard(
  table: LeastCountTable,
  playerId: string,
  from: DrawSource,
  randomBelow: RandomBelow
): LeastCountTable {
  assertTurn(table, playerId);
  assertStage(table, 'draw');
  if (from === 'open') return drawFromOpen(table, playerId);
  if (!isClosedDrawAvailable(table.closedDeck, table.openPile)) {
    throw illegal('DECK_EMPTY', 'There are no cards left to draw.');
  }
  return drawFromClosed(table, playerId, randomBelow);
}

function layRun(
  table: LeastCountTable,
  playerId: string,
  cards: ShowdownCardCode[]
): LeastCountTable {
  assertTurn(table, playerId);
  assertStage(table, 'discard');
  if (laidRunOf(table, playerId)) {
    throw illegal('RUN_ALREADY_LAID', 'You have already laid your pure sequence.');
  }
  const hand = table.hands[playerId];
  const allInHand = cards.every((card) => hand.includes(card));
  if (!allInHand || new Set(cards).size !== cards.length) {
    throw illegal('CARD_NOT_IN_HAND', 'Those cards are not all in your hand.');
  }
  if (!isPureRunCodes(cards)) {
    throw illegal(
      'NOT_A_PURE_RUN',
      'A pure sequence is four cards of one suit in consecutive rank, with no wilds.'
    );
  }
  return progress(table, {
    hands: handsWith(table.hands, playerId, removeCards(hand, cards)),
    laidRuns: { ...table.laidRuns, [playerId]: [...cards] },
    lastEvent: eventFor(table, playerId, 'lay', { laidRun: [...cards] }),
  });
}

function discardCard(
  table: LeastCountTable,
  playerId: string,
  card: ShowdownCardCode
): LeastCountTable {
  assertTurn(table, playerId);
  assertStage(table, 'discard');
  if (mustLayRun(table, playerId)) {
    throw illegal('LAY_RUN_FIRST', 'You hold a pure sequence. Lay it down before you discard.');
  }
  const hand = table.hands[playerId];
  if (!hand.includes(card)) throw illegal('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  const revealsTiplu = laidRunOf(table, playerId) !== null && !table.tipluSeenBy.includes(playerId);
  return progress(table, {
    stage: 'draw',
    turnSeat: nextSeatOf(table),
    hands: handsWith(table.hands, playerId, removeCard(hand, card)),
    openPile: [...table.openPile, card],
    tipluSeenBy: revealsTiplu ? [...table.tipluSeenBy, playerId] : table.tipluSeenBy,
    lastEvent: eventFor(table, playerId, 'discard', {
      discarded: card,
      revealedTiplu: revealsTiplu,
    }),
  });
}

function declareShow(table: LeastCountTable, playerId: string): LeastCountTable {
  assertTurn(table, playerId);
  if (table.stage !== 'draw') {
    throw illegal('SHOW_AFTER_DRAW', 'You can only call Show before you draw.');
  }
  if (!laidRunOf(table, playerId)) {
    throw illegal('NO_PURE_RUN', 'Lay your four-card pure sequence before you show.');
  }
  if (!canDeclare(table.hands[playerId], table.tipluRank)) {
    throw illegal(
      'NOT_A_VALID_SHOW',
      'Your hand does not make three groups with at least one sequence.'
    );
  }
  return progress(table, {
    reveal: buildReveal(table, playerId),
    lastEvent: eventFor(table, playerId, 'show'),
  });
}

export function applyLeastCountMove(
  table: LeastCountTable,
  playerId: string,
  move: LeastCountMove,
  randomBelow: RandomBelow
): LeastCountTable {
  switch (move.type) {
    case 'draw':
      return drawCard(table, playerId, move.from, randomBelow);
    case 'lay-run':
      return layRun(table, playerId, move.cards);
    case 'discard':
      return discardCard(table, playerId, move.card);
    case 'show':
      return declareShow(table, playerId);
  }
}
