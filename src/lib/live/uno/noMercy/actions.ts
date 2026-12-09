import type { RandomBelow } from '@/lib/cards/shuffle';
import { colourOfCode, isWildKind, parseUnoCard, type UnoCard, type UnoColour } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import {
  currentPlayerId,
  handOf,
  illegal,
  openCardOf,
  removeFirst,
  withoutPlayer,
} from '../core/table';
import type { UnoAction, UnoEffect, UnoEvent, UnoPenalty } from '../core/types';
import { drawNoMercyCard, giveCards, settleEliminations, withHandFor } from './piles';
import {
  ELIMINATION_HAND_SIZE,
  choosesOwnColour,
  drawEffectOf,
  drawValueOf,
  drawValueOfKind,
  isReverseDrawFour,
  isSeven,
  isZero,
} from './rules';
import {
  activePlayerIds,
  flipped,
  isEliminated,
  nextActivePlayer,
  withTurn,
} from './seats';
import type { NoMercyTable } from './types';

type PlayAction = Extract<UnoAction, { type: 'play' }>;
type NameColourAction = Extract<UnoAction, { type: 'name-colour' }>;

interface Outcome {
  table: NoMercyTable;
  effects: UnoEffect[];
  otherPlayerId: string | null;
}

const CAUGHT_DRAW_COUNT = 2;
const SKIP_STEPS = 2;
const SINGLE_STEP = 1;
const TWO_PLAYERS = 2;

function outcome(table: NoMercyTable, effects: UnoEffect[], otherPlayerId: string | null): Outcome {
  return { table, effects, otherPlayerId };
}

function reshuffleEffects(reshuffled: boolean): UnoEffect[] {
  return reshuffled ? ['reshuffle'] : [];
}

function closeRoundIfOneLeft(table: NoMercyTable): NoMercyTable {
  const remaining = activePlayerIds(table);
  if (table.winnerId !== null || remaining.length !== 1) return table;
  return { ...table, winnerId: remaining[0] };
}

function finish(table: NoMercyTable, effects: UnoEffect[], otherPlayerId: string | null): Outcome {
  const settled = settleEliminations(table);
  const eliminationEffects: UnoEffect[] = settled.eliminatedIds.length > 0 ? ['eliminated'] : [];
  return outcome(closeRoundIfOneLeft(settled.table), [...effects, ...eliminationEffects], otherPlayerId);
}

function assertTurn(table: NoMercyTable, playerId: string) {
  if (table.colourChoice !== null) {
    throw illegal('COLOUR_CHOICE_PENDING', 'Waiting for a colour to be named.');
  }
  if (currentPlayerId(table) !== playerId) throw illegal('NOT_YOUR_TURN', 'It is not your turn.');
}

function canPlayOn(table: NoMercyTable, card: UnoCard): boolean {
  if (table.penalty) {
    const value = drawValueOf(card);
    return value !== null && value >= (drawValueOfKind(table.penalty.source) ?? 0);
  }
  return matchesOpenCard(card, openCardOf(table), table.activeColour);
}

function assertPlayable(table: NoMercyTable, card: UnoCard) {
  if (canPlayOn(table, card)) return;
  if (table.penalty) {
    throw illegal('MUST_TAKE_PENALTY', 'Draw the penalty, or stack a Draw card of equal or higher value.');
  }
  throw illegal('CARD_DOES_NOT_MATCH', 'That card does not match the open card.');
}

function assertColour(card: UnoCard, colour: UnoColour | undefined) {
  if (card.kind === 'wild-color-roulette') {
    if (colour !== undefined) {
      throw illegal('COLOUR_NOT_ALLOWED', 'Wild Color Roulette takes no colour: the next player names one.');
    }
    return;
  }
  if (choosesOwnColour(card.kind) && colour === undefined) {
    throw illegal('COLOUR_REQUIRED', 'Choose a colour for the wild card.');
  }
  if (!isWildKind(card.kind) && colour !== undefined) {
    throw illegal('COLOUR_NOT_ALLOWED', 'Only wild cards take a colour.');
  }
}

function assertTarget(table: NoMercyTable, playerId: string, card: UnoCard, target: string | undefined) {
  if (isSeven(card)) {
    if (target === undefined) throw illegal('TARGET_REQUIRED', 'Choose the player to swap hands with.');
    if (target === playerId || !table.seats.includes(target) || isEliminated(table, target)) {
      throw illegal('INVALID_TARGET', 'Choose another player who is still in the round.');
    }
    return;
  }
  if (target !== undefined) throw illegal('TARGET_NOT_ALLOWED', 'Only a 7 takes a swap target.');
}

function activeColourAfter(card: UnoCard, colour: UnoColour | undefined): UnoColour | null {
  if (card.colour !== null) return card.colour;
  if (card.kind === 'wild-color-roulette') return null;
  return colour ?? null;
}

function cardMatchEffects(card: UnoCard, table: NoMercyTable): UnoEffect[] {
  if (table.penalty || isWildKind(card.kind)) return [];
  const openCard = openCardOf(table);
  if (card.colour !== null && card.colour === table.activeColour) return ['matched-colour'];
  if (card.kind === 'number' && openCard.kind === 'number' && card.value === openCard.value) {
    return ['matched-number'];
  }
  return ['matched-symbol'];
}

function sevenSwap(table: NoMercyTable, playerId: string, target: string, effects: UnoEffect[]): Outcome {
  const hands = {
    ...table.hands,
    [playerId]: handOf(table, target),
    [target]: handOf(table, playerId),
  };
  const next = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
  return outcome(withTurn({ ...table, hands }, next), [...effects, 'seven-swap'], target);
}

function zeroPass(table: NoMercyTable, playerId: string, effects: UnoEffect[]): Outcome {
  const order = activePlayerIds(table);
  const seatCount = order.length;
  const hands = { ...table.hands };
  order.forEach((holder, index) => {
    hands[order[(index + table.direction + seatCount) % seatCount]] = handOf(table, holder);
  });
  const next = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
  return outcome(withTurn({ ...table, hands }, next), [...effects, 'zero-pass'], null);
}

function drawPlay(table: NoMercyTable, playerId: string, card: UnoCard, effects: UnoEffect[]): Outcome {
  const reverses = isReverseDrawFour(card.kind);
  const direction = reverses ? flipped(table.direction) : table.direction;
  const directed: NoMercyTable = { ...table, direction };
  const twoPlayersLeft = activePlayerIds(table).length === TWO_PLAYERS;
  const target =
    reverses && twoPlayersLeft
      ? playerId
      : nextActivePlayer(directed, playerId, direction, SINGLE_STEP);
  const carried = table.penalty?.amount ?? 0;
  const penalty: UnoPenalty = {
    targetId: target,
    playedById: playerId,
    amount: carried + (drawValueOf(card) ?? 0),
    source: card.kind,
    challengeColour: null,
    challengeable: false,
    stackable: true,
  };
  const drawEffect = drawEffectOf(card.kind);
  const stackEffects: UnoEffect[] = carried > 0 ? ['stacked'] : [];
  const reverseEffects: UnoEffect[] = reverses ? ['reverse'] : [];
  const kindEffects: UnoEffect[] = drawEffect ? [drawEffect] : [];
  return outcome(
    { ...withTurn(directed, target), penalty },
    [...effects, ...reverseEffects, ...stackEffects, ...kindEffects],
    target
  );
}

function resolveCardEffect(
  table: NoMercyTable,
  playerId: string,
  card: UnoCard,
  target: string | undefined,
  effects: UnoEffect[]
): Outcome {
  if (isSeven(card) && target !== undefined) return sevenSwap(table, playerId, target, effects);
  if (isZero(card)) return zeroPass(table, playerId, effects);
  if (card.kind === 'skip') {
    const skipped = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
    const next = nextActivePlayer(table, playerId, table.direction, SKIP_STEPS);
    return outcome(withTurn(table, next), [...effects, 'skip'], skipped);
  }
  if (card.kind === 'reverse') {
    const direction = flipped(table.direction);
    const reversed: NoMercyTable = { ...table, direction };
    if (activePlayerIds(table).length === TWO_PLAYERS) {
      const other = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
      return outcome(withTurn(reversed, playerId), [...effects, 'reverse', 'skip'], other);
    }
    const next = nextActivePlayer(reversed, playerId, direction, SINGLE_STEP);
    return outcome(withTurn(reversed, next), [...effects, 'reverse'], null);
  }
  if (drawValueOf(card) !== null) return drawPlay(table, playerId, card, effects);
  if (card.kind === 'skip-everyone') {
    return outcome(withTurn(table, playerId), [...effects, 'skip-everyone'], null);
  }
  if (card.kind === 'discard-all') {
    const next = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
    return outcome(withTurn(table, next), [...effects, 'discard-all'], null);
  }
  if (card.kind === 'wild-color-roulette') {
    const namer = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
    return outcome(
      { ...withTurn(table, namer), colourChoice: namer },
      [...effects, 'wild-color-roulette'],
      namer
    );
  }
  const next = nextActivePlayer(table, playerId, table.direction, SINGLE_STEP);
  return outcome(withTurn(table, next), effects, null);
}

function withUnoStatus(result: Outcome, playerId: string, calledUno: boolean): Outcome {
  if (handOf(result.table, playerId).length !== SINGLE_STEP) return result;
  if (calledUno) {
    return {
      ...result,
      table: { ...result.table, unoCalled: [...result.table.unoCalled, playerId] },
      effects: [...result.effects, 'uno'],
    };
  }
  return {
    ...result,
    table: { ...result.table, caughtWindow: { offenderId: playerId } },
    effects: [...result.effects, 'uno-missed'],
  };
}

function playAction(table: NoMercyTable, playerId: string, action: PlayAction): Outcome {
  assertTurn(table, playerId);
  const hand = handOf(table, playerId);
  if (!hand.includes(action.card)) throw illegal('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  if (table.drawn && action.card !== table.drawn.code) {
    throw illegal('DRAWN_CARD_ONLY', 'You must play the card you just drew.');
  }
  const card = parseUnoCard(action.card);
  if (!card) throw illegal('INVALID_CARD', 'That is not a known card.');
  assertPlayable(table, card);
  assertColour(card, action.colour);
  assertTarget(table, playerId, card, action.target);
  const remaining = removeFirst(hand, action.card);
  if (action.uno && remaining.length !== SINGLE_STEP) {
    throw illegal('UNO_NOT_LAST_CARD', 'Call UNO on your second-to-last card.');
  }
  const isDiscardAll = card.kind === 'discard-all';
  const tucked = isDiscardAll ? remaining.filter((code) => colourOfCode(code) === card.colour) : [];
  const kept = isDiscardAll ? remaining.filter((code) => colourOfCode(code) !== card.colour) : remaining;
  const played: NoMercyTable = {
    ...withHandFor(table, playerId, kept),
    discardPile: [...table.discardPile, ...tucked, action.card],
    activeColour: activeColourAfter(card, action.colour),
    drawn: null,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
    caughtWindow: null,
  };
  const effects = cardMatchEffects(card, table);
  if (kept.length === 0) {
    return outcome({ ...played, penalty: null, winnerId: playerId }, [...effects, 'went-out'], null);
  }
  const resolved = resolveCardEffect(played, playerId, card, action.target, effects);
  const finished = finish(resolved.table, resolved.effects, resolved.otherPlayerId);
  return withUnoStatus(finished, playerId, action.uno === true);
}

function takePenalty(table: NoMercyTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const penalty = table.penalty;
  if (!penalty) throw illegal('NOTHING_TO_DRAW', 'There is no penalty to draw.');
  const given = giveCards(table, playerId, penalty.amount, randomBelow);
  const effects: UnoEffect[] = ['drew-penalty', ...reshuffleEffects(given.reshuffled)];
  const settled = settleEliminations({ ...given.table, penalty: null });
  const next = nextActivePlayer(settled.table, playerId, table.direction, SINGLE_STEP);
  return finish(withTurn({ ...given.table, penalty: null, drawn: null }, next), effects, null);
}

function isPlayableCode(table: NoMercyTable, code: string): boolean {
  const card = parseUnoCard(code);
  return card !== null && matchesOpenCard(card, openCardOf(table), table.activeColour);
}

function drawUntilPlayable(table: NoMercyTable, playerId: string, randomBelow: RandomBelow): Outcome {
  let current = table;
  let reshuffled = false;
  let found: string | null = null;
  while (found === null && handOf(current, playerId).length < ELIMINATION_HAND_SIZE) {
    const draw = drawNoMercyCard(current, randomBelow);
    current = draw.table;
    reshuffled = reshuffled || draw.reshuffled;
    if (draw.code === null) break;
    current = withHandFor(current, playerId, [...handOf(current, playerId), draw.code]);
    if (isPlayableCode(table, draw.code)) found = draw.code;
  }
  const effects: UnoEffect[] = [found ? 'drew-playable' : 'drew-unplayable', ...reshuffleEffects(reshuffled)];
  const settled = settleEliminations(current).table;
  if (found !== null && !isEliminated(settled, playerId)) {
    return finish({ ...current, drawn: { playerId, code: found } }, effects, null);
  }
  const next = nextActivePlayer(settled, playerId, table.direction, SINGLE_STEP);
  return finish(withTurn(current, next), effects, null);
}

function drawAction(table: NoMercyTable, playerId: string, randomBelow: RandomBelow): Outcome {
  assertTurn(table, playerId);
  if (table.penalty) return takePenalty(table, playerId, randomBelow);
  if (table.drawn) throw illegal('ALREADY_DRAWN', 'You have drawn a playable card: play it.');
  if (handOf(table, playerId).some((code) => isPlayableCode(table, code))) {
    throw illegal('PLAYABLE_CARD_HELD', 'You hold a card you can play, so you cannot draw.');
  }
  return drawUntilPlayable(table, playerId, randomBelow);
}

function catchAction(table: NoMercyTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const window = table.caughtWindow;
  if (!window) throw illegal('NOTHING_TO_CATCH', 'Nobody can be caught right now.');
  if (window.offenderId === playerId) throw illegal('CANNOT_CATCH_OWN', 'You cannot catch yourself.');
  const given = giveCards(table, window.offenderId, CAUGHT_DRAW_COUNT, randomBelow);
  return finish(
    { ...given.table, caughtWindow: null },
    ['caught', ...reshuffleEffects(given.reshuffled)],
    window.offenderId
  );
}

function nameColourAction(
  table: NoMercyTable,
  playerId: string,
  colour: NameColourAction['colour'],
  randomBelow: RandomBelow
): Outcome {
  if (table.colourChoice !== playerId) {
    throw illegal('NO_COLOUR_CHOICE', 'No colour is waiting for you to name it.');
  }
  let current: NoMercyTable = { ...table, colourChoice: null, activeColour: colour };
  let reshuffled = false;
  let hit = false;
  while (!hit && handOf(current, playerId).length < ELIMINATION_HAND_SIZE) {
    const draw = drawNoMercyCard(current, randomBelow);
    current = draw.table;
    reshuffled = reshuffled || draw.reshuffled;
    if (draw.code === null) break;
    current = withHandFor(current, playerId, [...handOf(current, playerId), draw.code]);
    hit = colourOfCode(draw.code) === colour;
  }
  const settled = settleEliminations(current).table;
  const next = nextActivePlayer(settled, playerId, table.direction, SINGLE_STEP);
  const effects: UnoEffect[] = [
    'roulette-named',
    ...(hit ? (['roulette-hit'] as UnoEffect[]) : []),
    ...reshuffleEffects(reshuffled),
  ];
  return finish(withTurn({ ...current, unoCalled: withoutPlayer(current.unoCalled, playerId) }, next), effects, null);
}

function runAction(
  table: NoMercyTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow
): Outcome {
  switch (action.type) {
    case 'play':
      return playAction(table, playerId, action);
    case 'draw':
      return drawAction(table, playerId, randomBelow);
    case 'catch':
      return catchAction(table, playerId, randomBelow);
    case 'name-colour':
      return nameColourAction(table, playerId, action.colour, randomBelow);
    case 'pass':
    case 'challenge':
    case 'choose-colour':
      throw illegal('UNSUPPORTED_ACTION', 'That action is not part of UNO No Mercy.');
  }
}

export function applyNoMercyAction(
  table: NoMercyTable,
  playerId: string,
  action: UnoAction,
  randomBelow: RandomBelow
): NoMercyTable {
  if (!table.seats.includes(playerId)) throw illegal('NOT_SEATED', 'Only seated players can act.');
  if (isEliminated(table, playerId)) throw illegal('ELIMINATED', 'You are out of this round.');
  if (table.winnerId !== null) throw illegal('ROUND_OVER', 'This round is over.');
  const base: NoMercyTable = action.type === 'catch' ? table : { ...table, caughtWindow: null };
  const result = runAction(base, playerId, action, randomBelow);
  const event: UnoEvent = {
    seq: table.moveCount + 1,
    kind: action.type,
    playerId,
    otherPlayerId: result.otherPlayerId,
    effects: result.effects,
  };
  return { ...result.table, moveCount: table.moveCount + 1, lastEvent: event };
}
