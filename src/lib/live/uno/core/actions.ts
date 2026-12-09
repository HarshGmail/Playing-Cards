import type { RandomBelow } from '@/lib/cards/shuffle';
import {
  colourOfCode,
  isWildKind,
  parseUnoCard,
  type UnoCard,
  type UnoCardKind,
  type UnoColour,
} from './cards';
import { matchOf, matchesOpenCard, type UnoMatch } from './matching';
import { drawCards, drawOne } from './piles';
import {
  advanceTurn,
  currentPlayerId,
  handOf,
  illegal,
  openCardOf,
  playerAtSteps,
  removeFirst,
  withHand,
  withoutPlayer,
} from './table';
import type {
  UnoAction,
  UnoDirection,
  UnoEffect,
  UnoEvent,
  UnoPenalty,
  UnoTable,
  UnoVariantRules,
} from './types';

type PlayAction = Extract<UnoAction, { type: 'play' }>;

interface Outcome {
  table: UnoTable;
  effects: UnoEffect[];
  otherPlayerId: string | null;
}

interface Received {
  table: UnoTable;
  reshuffled: boolean;
}

const CHALLENGE_LOSS_EXTRA_CARDS = 2;
const CAUGHT_DRAW_COUNT = 2;
const TWO_PLAYER_TABLE = 2;
const SKIP_STEPS = 2;
const SINGLE_STEP = 1;

const MATCH_EFFECT: Record<UnoMatch, UnoEffect> = {
  colour: 'matched-colour',
  number: 'matched-number',
  symbol: 'matched-symbol',
};

const PENALTY_EFFECT: Partial<Record<UnoCardKind, UnoEffect>> = {
  'draw-two': 'draw-two',
  'wild-draw-four': 'wild-draw-four',
};

function outcome(
  table: UnoTable,
  effects: UnoEffect[] = [],
  otherPlayerId: string | null = null
): Outcome {
  return { table, effects, otherPlayerId };
}

function reshuffleEffects(reshuffled: boolean): UnoEffect[] {
  return reshuffled ? ['reshuffle'] : [];
}

function opposite(direction: UnoDirection): UnoDirection {
  return direction === 1 ? -1 : 1;
}

export function assertSeated(table: UnoTable, playerId: string) {
  if (!table.seats.includes(playerId)) throw illegal('NOT_SEATED', 'Only seated players can act.');
}

export function assertTurn(table: UnoTable, playerId: string) {
  if (table.colourChoice !== null) {
    throw illegal('COLOUR_CHOICE_PENDING', 'The first player must choose a colour.');
  }
  if (currentPlayerId(table) !== playerId) throw illegal('NOT_YOUR_TURN', 'It is not your turn.');
}

function assertCanPlay(table: UnoTable, card: UnoCard) {
  if (table.penalty) {
    if (table.penalty.stackable && card.kind === table.penalty.source) return;
    throw illegal('MUST_TAKE_PENALTY', 'Draw the penalty, or stack another card of the same kind.');
  }
  if (!matchesOpenCard(card, openCardOf(table), table.activeColour)) {
    throw illegal('CARD_DOES_NOT_MATCH', 'That card does not match the open card.');
  }
}

function assertColour(card: UnoCard, colour: UnoColour | undefined) {
  if (isWildKind(card.kind) && colour === undefined) {
    throw illegal('COLOUR_REQUIRED', 'Choose a colour for the wild card.');
  }
  if (!isWildKind(card.kind) && colour !== undefined) {
    throw illegal('COLOUR_NOT_ALLOWED', 'Only wild cards take a colour.');
  }
}

function receiveCards(
  table: UnoTable,
  playerId: string,
  count: number,
  randomBelow: RandomBelow
): Received {
  const drawn = drawCards(table, playerId, count, randomBelow);
  return {
    table: {
      ...withHand(table, playerId, [...handOf(table, playerId), ...drawn.drawn]),
      drawPile: drawn.piles.drawPile,
      discardPile: drawn.piles.discardPile,
      unoCalled: withoutPlayer(table.unoCalled, playerId),
    },
    reshuffled: drawn.reshuffled,
  };
}

function applyCardEffects(
  rules: UnoVariantRules,
  table: UnoTable,
  playerId: string,
  card: UnoCard,
  previousColour: UnoColour | null,
  next: UnoTable,
  effects: UnoEffect[]
): Outcome {
  if (card.kind === 'skip') {
    effects.push('skip');
    return outcome(advanceTurn(next, SKIP_STEPS), effects, playerAtSteps(table, SINGLE_STEP));
  }
  if (card.kind === 'reverse') {
    effects.push('reverse');
    if (table.seats.length === TWO_PLAYER_TABLE) {
      effects.push('skip');
      return outcome(next, effects, playerAtSteps(table, SINGLE_STEP));
    }
    return outcome(advanceTurn({ ...next, direction: opposite(table.direction) }, SINGLE_STEP), effects);
  }
  const penaltyRule = rules.penaltyFor(card);
  if (penaltyRule) {
    const target = playerAtSteps(table, SINGLE_STEP);
    const penaltyEffect = PENALTY_EFFECT[card.kind];
    if (penaltyEffect) effects.push(penaltyEffect);
    const carried = table.penalty?.amount ?? 0;
    const penalty: UnoPenalty = {
      targetId: target,
      playedById: playerId,
      amount: carried + penaltyRule.amount,
      source: card.kind,
      challengeColour: previousColour,
      challengeable: penaltyRule.challengeable,
      stackable: penaltyRule.stackable,
    };
    return outcome({ ...advanceTurn(next, SINGLE_STEP), penalty }, effects, target);
  }
  return outcome(advanceTurn(next, SINGLE_STEP), effects);
}

function playCard(
  rules: UnoVariantRules,
  table: UnoTable,
  playerId: string,
  action: PlayAction,
  randomBelow: RandomBelow
): Outcome {
  assertTurn(table, playerId);
  const hand = handOf(table, playerId);
  if (!hand.includes(action.card)) throw illegal('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  if (table.drawn && action.card !== table.drawn.code) {
    throw illegal('DRAWN_CARD_ONLY', 'You may only play the card you just drew, or pass.');
  }
  const card = parseUnoCard(action.card);
  if (!card) throw illegal('INVALID_CARD', 'That is not a known card.');
  assertCanPlay(table, card);
  assertColour(card, action.colour);
  const remaining = removeFirst(hand, action.card);
  if (action.uno && remaining.length !== 1) {
    throw illegal('UNO_NOT_LAST_CARD', 'Call UNO on your second-to-last card.');
  }
  const openCard = openCardOf(table);
  const previousColour = table.activeColour;
  const effects: UnoEffect[] = [];
  const match = matchOf(card, openCard, previousColour);
  if (match && !isWildKind(card.kind)) effects.push(MATCH_EFFECT[match]);
  if (isWildKind(card.kind)) effects.push('wild');

  const played: UnoTable = {
    ...withHand(table, playerId, remaining),
    discardPile: [...table.discardPile, action.card],
    activeColour: isWildKind(card.kind) ? (action.colour ?? null) : card.colour,
    drawn: null,
    penalty: null,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
  };

  if (rules.isOut(remaining)) {
    effects.push('went-out');
    const penaltyRule = rules.penaltyFor(card);
    if (!penaltyRule) return outcome({ ...played, winnerId: playerId }, effects);
    const target = playerAtSteps(table, SINGLE_STEP);
    const penaltyEffect = PENALTY_EFFECT[card.kind];
    if (penaltyEffect) effects.push(penaltyEffect);
    const received = receiveCards(played, target, penaltyRule.amount, randomBelow);
    effects.push(...reshuffleEffects(received.reshuffled));
    return outcome({ ...received.table, winnerId: playerId }, effects, target);
  }

  const result = applyCardEffects(rules, table, playerId, card, previousColour, played, effects);
  if (remaining.length !== 1) return result;
  if (action.uno) {
    return outcome(
      { ...result.table, unoCalled: [...result.table.unoCalled, playerId] },
      [...result.effects, 'uno'],
      result.otherPlayerId
    );
  }
  return outcome(
    { ...result.table, caughtWindow: { offenderId: playerId } },
    [...result.effects, 'uno-missed'],
    result.otherPlayerId
  );
}

function drawAction(
  rules: UnoVariantRules,
  table: UnoTable,
  playerId: string,
  randomBelow: RandomBelow
): Outcome {
  assertTurn(table, playerId);
  if (table.penalty) {
    const received = receiveCards(table, playerId, table.penalty.amount, randomBelow);
    return outcome(
      advanceTurn({ ...received.table, penalty: null }, SINGLE_STEP),
      ['drew-penalty', ...reshuffleEffects(received.reshuffled)]
    );
  }
  if (table.drawn) throw illegal('ALREADY_DRAWN', 'You have already drawn this turn.');
  const pile = drawOne({ drawPile: table.drawPile, discardPile: table.discardPile }, randomBelow);
  const reshuffle = reshuffleEffects(pile.reshuffled);
  if (pile.code === null) {
    return outcome(advanceTurn(table, SINGLE_STEP), ['drew-unplayable', ...reshuffle]);
  }
  const card = parseUnoCard(pile.code);
  const hand = [...handOf(table, playerId), pile.code];
  const received: UnoTable = {
    ...withHand(table, playerId, hand),
    drawPile: pile.drawPile,
    discardPile: pile.discardPile,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
  };
  const playable =
    card !== null &&
    rules.isLegalPlay(card, { hand, openCard: openCardOf(table), activeColour: table.activeColour });
  if (playable) {
    return outcome({ ...received, drawn: { playerId, code: pile.code } }, ['drew-playable', ...reshuffle]);
  }
  return outcome(advanceTurn(received, SINGLE_STEP), ['drew-unplayable', ...reshuffle]);
}

function passAction(table: UnoTable, playerId: string): Outcome {
  assertTurn(table, playerId);
  if (!table.drawn || table.drawn.playerId !== playerId) {
    throw illegal('NOTHING_TO_PASS', 'There is no drawn card to pass on.');
  }
  return outcome(advanceTurn({ ...table, drawn: null }, SINGLE_STEP), ['passed']);
}

function challengeAction(
  table: UnoTable,
  playerId: string,
  randomBelow: RandomBelow
): Outcome {
  assertTurn(table, playerId);
  const penalty = table.penalty;
  if (!penalty || !penalty.challengeable || penalty.targetId !== playerId) {
    throw illegal('NOTHING_TO_CHALLENGE', 'There is no card to challenge.');
  }
  const offenderHand = handOf(table, penalty.playedById);
  const guilty =
    penalty.challengeColour !== null &&
    offenderHand.some((code) => colourOfCode(code) === penalty.challengeColour);
  if (guilty) {
    const received = receiveCards(table, penalty.playedById, penalty.amount, randomBelow);
    return outcome(
      { ...received.table, penalty: null },
      ['challenge-guilty', ...reshuffleEffects(received.reshuffled)],
      penalty.playedById
    );
  }
  const received = receiveCards(
    table,
    playerId,
    penalty.amount + CHALLENGE_LOSS_EXTRA_CARDS,
    randomBelow
  );
  return outcome(
    advanceTurn({ ...received.table, penalty: null }, SINGLE_STEP),
    ['challenge-innocent', ...reshuffleEffects(received.reshuffled)],
    penalty.playedById
  );
}

function catchAction(table: UnoTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const window = table.caughtWindow;
  if (!window) throw illegal('NOTHING_TO_CATCH', 'Nobody can be caught right now.');
  if (window.offenderId === playerId) throw illegal('CANNOT_CATCH_OWN', 'You cannot catch yourself.');
  const received = receiveCards(table, window.offenderId, CAUGHT_DRAW_COUNT, randomBelow);
  return outcome(
    { ...received.table, caughtWindow: null },
    ['caught', ...reshuffleEffects(received.reshuffled)],
    window.offenderId
  );
}

function chooseColourAction(table: UnoTable, playerId: string, colour: UnoColour): Outcome {
  if (table.colourChoice !== playerId) {
    throw illegal('NO_COLOUR_CHOICE', 'No colour choice is waiting for you.');
  }
  return outcome({ ...table, activeColour: colour, colourChoice: null }, ['colour-chosen']);
}

function runAction(
  rules: UnoVariantRules,
  table: UnoTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow
): Outcome {
  switch (action.type) {
    case 'play':
      return playCard(rules, table, playerId, action, randomBelow);
    case 'draw':
      return drawAction(rules, table, playerId, randomBelow);
    case 'pass':
      return passAction(table, playerId);
    case 'challenge':
      return challengeAction(table, playerId, randomBelow);
    case 'catch':
      return catchAction(table, playerId, randomBelow);
    case 'choose-colour':
      return chooseColourAction(table, playerId, action.colour);
    case 'name-colour':
      throw illegal('UNSUPPORTED_ACTION', 'This action belongs to another UNO variant.');
  }
}

export function applyUnoAction(
  rules: UnoVariantRules,
  table: UnoTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow
): UnoTable {
  assertSeated(table, playerId);
  if (table.winnerId !== null) throw illegal('ROUND_OVER', 'This round is over.');
  const base: UnoTable = action.type === 'catch' ? table : { ...table, caughtWindow: null };
  const result = runAction(rules, base, playerId, action, randomBelow);
  const event: UnoEvent = {
    seq: table.moveCount + 1,
    kind: action.type,
    playerId,
    otherPlayerId: result.otherPlayerId,
    effects: result.effects,
  };
  return { ...result.table, moveCount: table.moveCount + 1, lastEvent: event };
}
