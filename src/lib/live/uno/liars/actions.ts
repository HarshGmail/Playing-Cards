import type { RandomBelow } from '@/lib/cards/shuffle';
import { assertSeated, assertTurn } from '../core/actions';
import { parseUnoCard, type UnoCard, type UnoCardKind, type UnoColour } from '../core/cards';
import { matchOf, matchesOpenCard, type UnoMatch } from '../core/matching';
import { drawOne } from '../core/piles';
import { handOf, illegal, removeFirst, withoutPlayer } from '../core/table';
import type { UnoDirection, UnoEffect, UnoEvent, UnoPenalty } from '../core/types';
import { claimNeedsColour, isPlausibleClaim } from './claims';
import {
  colourOfFace,
  faceCardOf,
  isLiarsCardCode,
  isWildLiarsChallenge,
  plainCodeOf,
  WILD_LIARS_CHALLENGE,
} from './cards';
import {
  applyHandEffect,
  dealTo,
  handEffectEvents,
  isLiarsRoundOver,
  isPlayableNow,
  openCardOf,
  playerAfter,
  reshuffleEffects,
  setHand,
  stepTurn,
  turnAfter,
} from './state';
import type {
  LiarsAction,
  LiarsClaim,
  LiarsHandEffect,
  LiarsReveal,
  LiarsTable,
  LiarsVerdict,
} from './types';

type PlayAction = Extract<LiarsAction, { type: 'play' }>;

interface Outcome {
  table: LiarsTable;
  effects: UnoEffect[];
  otherPlayerId: string | null;
}

interface ClaimEffect {
  table: LiarsTable;
  effects: UnoEffect[];
  otherPlayerId: string | null;
  handEffect: LiarsHandEffect | null;
}

const DRAW_TWO_AMOUNT = 2;
const WILD_DRAW_FOUR_AMOUNT = 4;
const CAUGHT_DRAW_COUNT = 2;
const CHALLENGER_DRAW_COUNT = 1;
const BLUFF_DRAW_COUNT = 1;
const REGULAR_FACE_DOWN_DRAW_COUNT = 6;
const SKIP_STEPS = 2;
const SINGLE_STEP = 1;
const TWO_PLAYER_TABLE = 2;
const PASS_HANDS_VALUE = 0;
const SWAP_HANDS_VALUE = 7;
const UNO_LAST_CARD_SIZE = 1;

const MATCH_EFFECT: Record<UnoMatch, UnoEffect> = {
  colour: 'matched-colour',
  number: 'matched-number',
  symbol: 'matched-symbol',
};

const WILD_CHALLENGE_ACTIONS: ReadonlyArray<LiarsAction['type']> = [
  'answer-wild-challenge',
  'reveal-wild-challenge',
  'catch',
];

function outcome(table: LiarsTable, effects: UnoEffect[] = [], otherPlayerId: string | null = null): Outcome {
  return { table, effects, otherPlayerId };
}

function opposite(direction: UnoDirection): UnoDirection {
  return direction === 1 ? -1 : 1;
}

function penaltyOn(
  table: LiarsTable,
  playedById: string,
  targetId: string,
  amount: number,
  source: UnoCardKind
): UnoPenalty {
  return {
    targetId,
    playedById,
    amount,
    source,
    challengeColour: null,
    challengeable: false,
    stackable: false,
  };
}

function unoOutcome(
  table: LiarsTable,
  playerId: string,
  handSize: number,
  called: boolean | undefined
): { table: LiarsTable; effects: UnoEffect[] } {
  if (handSize !== UNO_LAST_CARD_SIZE) return { table, effects: [] };
  if (called) {
    return { table: { ...table, unoCalled: [...table.unoCalled, playerId] }, effects: ['uno'] };
  }
  return { table: { ...table, caughtWindow: { offenderId: playerId } }, effects: ['uno-missed'] };
}

function swapTargetOf(table: LiarsTable, playerId: string, swapWith: string | undefined): string {
  if (!swapWith || swapWith === playerId || !table.seats.includes(swapWith)) {
    throw illegal('SWAP_TARGET_REQUIRED', 'Choose a player to swap hands with.');
  }
  return swapWith;
}

function handEffectFor(
  table: LiarsTable,
  playerId: string,
  value: number | null,
  swapWith: string | undefined
): LiarsHandEffect | null {
  if (value === PASS_HANDS_VALUE) return { type: 'pass-hands' };
  if (value === SWAP_HANDS_VALUE) {
    return { type: 'swap', withPlayerId: swapTargetOf(table, playerId, swapWith) };
  }
  return null;
}

function closeClaimForTurn(table: LiarsTable): { table: LiarsTable; effects: UnoEffect[] } {
  const claim = table.claim;
  if (!claim) return { table, effects: [] };
  if (claim.goingOut) {
    throw illegal('CLAIM_PENDING', 'Accept the win, or wait for the card to be challenged.');
  }
  const closed = applyHandEffect({ ...table, claim: null }, claim.playedById, claim.handEffect);
  return { table: closed, effects: ['claim-stood', ...handEffectEvents(claim.handEffect)] };
}

function verdictOf(claim: LiarsClaim): LiarsVerdict {
  if (!isLiarsCardCode(claim.actualCode)) return 'regular';
  return plainCodeOf(claim.actualCode) === claim.claimedCode ? 'truth' : 'lie';
}

function settleWin(
  table: LiarsTable,
  randomBelow: RandomBelow
): { table: LiarsTable; reshuffled: boolean } {
  const penalty = table.penalty;
  if (!penalty) return { table, reshuffled: false };
  const dealt = dealTo(table, penalty.targetId, penalty.amount, randomBelow);
  return { table: { ...dealt.table, penalty: null }, reshuffled: dealt.reshuffled };
}

function applyClaimEffect(
  table: LiarsTable,
  playerId: string,
  claimCard: UnoCard,
  goingOut: boolean,
  swapWith: string | undefined
): ClaimEffect {
  if (claimCard.kind === 'draw-two' || claimCard.kind === 'wild-draw-four') {
    const isDrawTwo = claimCard.kind === 'draw-two';
    const target = playerAfter(table, playerId, SINGLE_STEP);
    const amount = isDrawTwo ? DRAW_TWO_AMOUNT : WILD_DRAW_FOUR_AMOUNT;
    const penalised = {
      ...table,
      penalty: penaltyOn(table, playerId, target, amount, claimCard.kind),
    };
    return {
      table: stepTurn(penalised, SINGLE_STEP),
      effects: isDrawTwo ? ['draw-two'] : ['wild', 'wild-draw-four'],
      otherPlayerId: target,
      handEffect: null,
    };
  }
  if (claimCard.kind === 'skip') {
    return {
      table: stepTurn(table, SKIP_STEPS),
      effects: ['skip'],
      otherPlayerId: playerAfter(table, playerId, SINGLE_STEP),
      handEffect: null,
    };
  }
  if (claimCard.kind === 'reverse') {
    if (table.seats.length === TWO_PLAYER_TABLE) {
      return {
        table,
        effects: ['reverse', 'skip'],
        otherPlayerId: playerAfter(table, playerId, SINGLE_STEP),
        handEffect: null,
      };
    }
    const reversed = { ...table, direction: opposite(table.direction) };
    return {
      table: stepTurn(reversed, SINGLE_STEP),
      effects: ['reverse'],
      otherPlayerId: null,
      handEffect: null,
    };
  }
  const stepped = stepTurn(table, SINGLE_STEP);
  if (goingOut) return { table: stepped, effects: [], otherPlayerId: null, handEffect: null };
  const handEffect = handEffectFor(table, playerId, claimCard.value, swapWith);
  return { table: stepped, effects: [], otherPlayerId: null, handEffect };
}

function playFaceUp(table: LiarsTable, playerId: string, action: PlayAction, card: UnoCard): Outcome {
  if (isLiarsCardCode(action.card)) {
    throw illegal('LIARS_CARD_FACE_DOWN', "Liar's Cards are played face down.");
  }
  if (card.kind !== 'number') throw illegal('INVALID_CARD', 'Only number cards are played face up.');
  if (action.colour !== undefined) throw illegal('COLOUR_NOT_ALLOWED', 'Only wild cards take a colour.');
  const openCard = openCardOf(table);
  if (!matchesOpenCard(card, openCard, table.activeColour)) {
    throw illegal('CARD_DOES_NOT_MATCH', 'That card does not match the open card.');
  }
  const remaining = removeFirst(handOf(table, playerId), action.card);
  if (action.uno && remaining.length !== UNO_LAST_CARD_SIZE) {
    throw illegal('UNO_NOT_LAST_CARD', 'Call UNO on your second-to-last card.');
  }
  const match = matchOf(card, openCard, table.activeColour);
  const matchEffects: UnoEffect[] = match ? [MATCH_EFFECT[match]] : [];
  const placed: LiarsTable = {
    ...setHand(table, playerId, remaining),
    discardPile: [...table.discardPile, action.card],
    openFace: plainCodeOf(action.card),
    openHidden: false,
    activeColour: card.colour,
    drawn: null,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
  };
  if (remaining.length === 0) {
    return outcome(
      { ...placed, winnerIds: [playerId], winnerId: playerId },
      [...matchEffects, 'went-out']
    );
  }
  const handEffect = handEffectFor(table, playerId, card.value, action.swapWith);
  const withEffect = applyHandEffect(placed, playerId, handEffect);
  const uno = unoOutcome(withEffect, playerId, handOf(withEffect, playerId).length, action.uno);
  return outcome(stepTurn(uno.table, SINGLE_STEP), [
    ...matchEffects,
    ...handEffectEvents(handEffect),
    ...uno.effects,
  ]);
}

function playFaceDown(table: LiarsTable, playerId: string, action: PlayAction, card: UnoCard): Outcome {
  const claimCode = action.claim;
  if (!claimCode || !isPlausibleClaim(claimCode, table.openFace, table.activeColour)) {
    throw illegal('IMPLAUSIBLE_CLAIM', 'That claim is not a legal play on this card.');
  }
  const claimCard = parseUnoCard(claimCode);
  if (!claimCard) throw illegal('IMPLAUSIBLE_CLAIM', 'That claim is not a known card.');
  if (!isLiarsCardCode(action.card) && !matchesOpenCard(card, openCardOf(table), table.activeColour)) {
    throw illegal('CARD_DOES_NOT_MATCH', 'That card does not match the open card.');
  }
  if (claimNeedsColour(claimCode) && action.colour === undefined) {
    throw illegal('COLOUR_REQUIRED', 'Choose the colour for the Wild Draw Four.');
  }
  if (!claimNeedsColour(claimCode) && action.colour !== undefined) {
    throw illegal('COLOUR_NOT_ALLOWED', 'Only a Wild Draw Four claim takes a colour.');
  }
  const remaining = removeFirst(handOf(table, playerId), action.card);
  if (action.uno && remaining.length !== UNO_LAST_CARD_SIZE) {
    throw illegal('UNO_NOT_LAST_CARD', 'Call UNO on your second-to-last card.');
  }
  const goingOut = remaining.length === 0;
  const claimColour: UnoColour | null = claimNeedsColour(claimCode)
    ? (action.colour ?? null)
    : claimCard.colour;
  const placed: LiarsTable = {
    ...setHand(table, playerId, remaining),
    discardPile: [...table.discardPile, action.card],
    openFace: claimCode,
    openHidden: true,
    activeColour: claimColour,
    drawn: null,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
  };
  const claimed = applyClaimEffect(placed, playerId, claimCard, goingOut, action.swapWith);
  const claim: LiarsClaim = {
    playedById: playerId,
    actualCode: action.card,
    claimedCode: claimCode,
    goingOut,
    handEffect: claimed.handEffect,
    previousOpenFace: table.openFace,
    previousOpenHidden: table.openHidden,
    previousActiveColour: table.activeColour,
    previousDirection: table.direction,
  };
  const withClaim: LiarsTable = {
    ...claimed.table,
    claim,
    winnerIds: goingOut ? [playerId] : [],
    winnerId: goingOut ? playerId : null,
  };
  const uno = unoOutcome(withClaim, playerId, remaining.length, action.uno);
  return outcome(
    uno.table,
    [
      'face-down',
      ...claimed.effects,
      ...(goingOut ? (['went-out'] as UnoEffect[]) : []),
      ...uno.effects,
    ],
    claimed.otherPlayerId
  );
}

function playWildLiarsChallenge(
  table: LiarsTable,
  playerId: string,
  action: PlayAction
): Outcome {
  if (action.faceDown) {
    throw illegal('WILD_CHALLENGE_FACE_UP', "The Wild Liar's Challenge is always played face up.");
  }
  if (action.colour === undefined) throw illegal('COLOUR_REQUIRED', 'Choose the colour to challenge for.');
  if (action.claim !== undefined) throw illegal('CLAIM_NOT_ALLOWED', "Only Liar's Cards are claimed.");
  const remaining = removeFirst(handOf(table, playerId), action.card);
  if (action.uno && remaining.length !== UNO_LAST_CARD_SIZE) {
    throw illegal('UNO_NOT_LAST_CARD', 'Call UNO on your second-to-last card.');
  }
  const started: LiarsTable = {
    ...setHand(table, playerId, remaining),
    discardPile: [...table.discardPile, WILD_LIARS_CHALLENGE],
    openFace: WILD_LIARS_CHALLENGE,
    openHidden: false,
    activeColour: action.colour,
    drawn: null,
    unoCalled: withoutPlayer(table.unoCalled, playerId),
    wildChallenge: { chooserId: playerId, colour: action.colour, responses: {}, reveals: [] },
  };
  const uno = unoOutcome(started, playerId, remaining.length, action.uno);
  return outcome(uno.table, ['wild', 'wild-challenge', ...uno.effects]);
}

function playAction(table: LiarsTable, playerId: string, action: PlayAction): Outcome {
  assertTurn(table, playerId);
  const closing = closeClaimForTurn(table);
  const current = closing.table;
  if (current.penalty) throw illegal('MUST_TAKE_PENALTY', 'Draw the penalty first.');
  if (!handOf(current, playerId).includes(action.card)) {
    throw illegal('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  }
  if (current.drawn && action.card !== current.drawn.code) {
    throw illegal('DRAWN_CARD_ONLY', 'You may only play the card you just drew, or pass.');
  }
  const played = isWildLiarsChallenge(action.card)
    ? playWildLiarsChallenge(current, playerId, action)
    : playCardFromHand(current, playerId, action);
  return outcome(played.table, [...closing.effects, ...played.effects], played.otherPlayerId);
}

function playCardFromHand(table: LiarsTable, playerId: string, action: PlayAction): Outcome {
  const card = faceCardOf(action.card);
  if (!card) throw illegal('INVALID_CARD', 'That is not a known card.');
  return action.faceDown
    ? playFaceDown(table, playerId, action, card)
    : playFaceUp(table, playerId, action, card);
}

function drawAction(table: LiarsTable, playerId: string, randomBelow: RandomBelow): Outcome {
  assertTurn(table, playerId);
  const closing = closeClaimForTurn(table);
  const current = closing.table;
  if (current.penalty) {
    const dealt = dealTo(current, playerId, current.penalty.amount, randomBelow);
    return outcome(
      stepTurn({ ...dealt.table, penalty: null }, SINGLE_STEP),
      [...closing.effects, 'drew-penalty', ...reshuffleEffects(dealt.reshuffled)]
    );
  }
  if (current.drawn) throw illegal('ALREADY_DRAWN', 'You have already drawn this turn.');
  const pile = drawOne({ drawPile: current.drawPile, discardPile: current.discardPile }, randomBelow);
  const reshuffle = reshuffleEffects(pile.reshuffled);
  if (pile.code === null) {
    return outcome(stepTurn(current, SINGLE_STEP), [...closing.effects, 'drew-unplayable', ...reshuffle]);
  }
  const withCard: LiarsTable = {
    ...setHand(current, playerId, [...handOf(current, playerId), pile.code]),
    drawPile: pile.drawPile,
    discardPile: pile.discardPile,
    unoCalled: withoutPlayer(current.unoCalled, playerId),
  };
  if (isPlayableNow(pile.code, current)) {
    return outcome(
      { ...withCard, drawn: { playerId, code: pile.code } },
      [...closing.effects, 'drew-playable', ...reshuffle]
    );
  }
  return outcome(stepTurn(withCard, SINGLE_STEP), [...closing.effects, 'drew-unplayable', ...reshuffle]);
}

function passAction(table: LiarsTable, playerId: string): Outcome {
  assertTurn(table, playerId);
  if (!table.drawn || table.drawn.playerId !== playerId) {
    throw illegal('NOTHING_TO_PASS', 'There is no drawn card to pass on.');
  }
  return outcome(stepTurn({ ...table, drawn: null }, SINGLE_STEP), ['passed']);
}

function truthChallenge(
  table: LiarsTable,
  challengerId: string,
  claim: LiarsClaim,
  randomBelow: RandomBelow
): Outcome {
  const dealt = dealTo(table, challengerId, CHALLENGER_DRAW_COUNT, randomBelow);
  let next: LiarsTable = applyHandEffect(
    { ...dealt.table, claim: null, openHidden: false },
    claim.playedById,
    claim.handEffect
  );
  const reshuffled = dealt.reshuffled;
  let settledReshuffle = false;
  if (claim.goingOut) {
    const settled = settleWin(next, randomBelow);
    next = settled.table;
    settledReshuffle = settled.reshuffled;
  }
  return outcome(
    {
      ...next,
      reveal: { playerId: claim.playedById, code: claim.actualCode, verdict: 'truth' },
    },
    [
      'challenge-truth',
      ...handEffectEvents(claim.handEffect),
      ...reshuffleEffects(reshuffled || settledReshuffle),
    ],
    claim.playedById
  );
}

function caughtBluff(
  table: LiarsTable,
  claim: LiarsClaim,
  verdict: Exclude<LiarsVerdict, 'truth'>,
  randomBelow: RandomBelow
): Outcome {
  const bluffer = claim.playedById;
  const reverted: LiarsTable = {
    ...table,
    claim: null,
    discardPile: table.discardPile.slice(0, -1),
    openFace: claim.previousOpenFace,
    openHidden: claim.previousOpenHidden,
    activeColour: claim.previousActiveColour,
    direction: claim.previousDirection,
    penalty: null,
    winnerIds: [],
    winnerId: null,
    turnSeat: turnAfter(table, bluffer, SINGLE_STEP, claim.previousDirection),
  };
  const returned = setHand(reverted, bluffer, [...handOf(reverted, bluffer), claim.actualCode]);
  const drawCount = verdict === 'regular' ? REGULAR_FACE_DOWN_DRAW_COUNT : BLUFF_DRAW_COUNT;
  const dealt = dealTo(returned, bluffer, drawCount, randomBelow);
  return outcome(
    {
      ...dealt.table,
      reveal: { playerId: bluffer, code: claim.actualCode, verdict },
    },
    [verdict === 'regular' ? 'challenge-regular' : 'challenge-lie', ...reshuffleEffects(dealt.reshuffled)],
    bluffer
  );
}

function challengeAction(table: LiarsTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const claim = table.claim;
  if (!claim) throw illegal('NOTHING_TO_CHALLENGE', 'There is no card to challenge.');
  if (claim.playedById === playerId) throw illegal('CANNOT_CHALLENGE_OWN', 'You cannot challenge your own card.');
  const verdict = verdictOf(claim);
  if (verdict === 'truth') return truthChallenge(table, playerId, claim, randomBelow);
  return caughtBluff(table, claim, verdict, randomBelow);
}

function acceptAction(table: LiarsTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const claim = table.claim;
  if (!claim || !claim.goingOut) throw illegal('NOTHING_TO_ACCEPT', 'There is no win waiting to be accepted.');
  assertTurn(table, playerId);
  const settled = settleWin({ ...table, claim: null }, randomBelow);
  return outcome(settled.table, ['claim-stood', ...reshuffleEffects(settled.reshuffled)]);
}

function catchAction(table: LiarsTable, playerId: string, randomBelow: RandomBelow): Outcome {
  const window = table.caughtWindow;
  if (!window) throw illegal('NOTHING_TO_CATCH', 'Nobody can be caught right now.');
  if (window.offenderId === playerId) throw illegal('CANNOT_CATCH_OWN', 'You cannot catch yourself.');
  const dealt = dealTo(table, window.offenderId, CAUGHT_DRAW_COUNT, randomBelow);
  return outcome(
    { ...dealt.table, caughtWindow: null },
    ['caught', ...reshuffleEffects(dealt.reshuffled)],
    window.offenderId
  );
}

function awaitingIdsOf(table: LiarsTable): string[] {
  const wildChallenge = table.wildChallenge;
  if (!wildChallenge) return [];
  return table.seats.filter(
    (playerId) => playerId !== wildChallenge.chooserId && wildChallenge.responses[playerId] === undefined
  );
}

function answerWildChallenge(table: LiarsTable, playerId: string, card: string): Outcome {
  const wildChallenge = table.wildChallenge;
  if (!wildChallenge) throw illegal('NO_WILD_CHALLENGE', "No Wild Liar's Challenge is under way.");
  if (playerId === wildChallenge.chooserId) {
    throw illegal('CHOOSER_WAITS', 'Wait for the others to put their cards down.');
  }
  if (wildChallenge.responses[playerId] !== undefined) {
    throw illegal('ALREADY_ANSWERED', 'You have already put a card down.');
  }
  const hand = handOf(table, playerId);
  if (!hand.includes(card)) throw illegal('CARD_NOT_IN_HAND', 'That card is not in your hand.');
  const holdsColour = hand.some((code) => colourOfFace(code) === wildChallenge.colour);
  if (holdsColour && colourOfFace(card) !== wildChallenge.colour) {
    throw illegal('COLOUR_CARD_REQUIRED', 'You hold a card of that colour, so put one of those down.');
  }
  return outcome(
    {
      ...setHand(table, playerId, removeFirst(hand, card)),
      wildChallenge: {
        ...wildChallenge,
        responses: { ...wildChallenge.responses, [playerId]: card },
      },
    },
    ['wild-challenge-answered']
  );
}

function finishWildChallenge(
  table: LiarsTable,
  extraEffects: UnoEffect[],
  otherPlayerId: string | null
): Outcome {
  const wildChallenge = table.wildChallenge;
  if (!wildChallenge) throw illegal('NO_WILD_CHALLENGE', "No Wild Liar's Challenge is under way.");
  const takenBack = (playerId: string) =>
    wildChallenge.reveals.some((reveal) => reveal.playerId === playerId && reveal.verdict === 'lie');
  const discarded = Object.entries(wildChallenge.responses)
    .filter(([playerId]) => !takenBack(playerId))
    .map(([, code]) => code);
  const pile = table.discardPile;
  const settled: LiarsTable = {
    ...table,
    discardPile: [...pile.slice(0, -1), ...discarded, ...pile.slice(-1)],
    wildChallenge: null,
    openHidden: false,
  };
  const winners = settled.seats.filter((playerId) => handOf(settled, playerId).length === 0);
  if (winners.length > 0) {
    return outcome(
      { ...settled, winnerIds: winners, winnerId: winners[0] },
      [...extraEffects, 'went-out'],
      otherPlayerId
    );
  }
  return outcome(stepTurn(settled, SINGLE_STEP), extraEffects, otherPlayerId);
}

function revealWildChallenge(
  table: LiarsTable,
  playerId: string,
  target: string,
  randomBelow: RandomBelow
): Outcome {
  const wildChallenge = table.wildChallenge;
  if (!wildChallenge) throw illegal('NO_WILD_CHALLENGE', "No Wild Liar's Challenge is under way.");
  if (playerId !== wildChallenge.chooserId) {
    throw illegal('NOT_CHOOSER', 'Only the player who played the challenge can reveal cards.');
  }
  if (awaitingIdsOf(table).length > 0) {
    throw illegal('AWAITING_ANSWERS', 'Wait until everyone has put a card down.');
  }
  const code = wildChallenge.responses[target];
  if (code === undefined) throw illegal('NOT_AN_ANSWER', 'That player has not put a card down.');
  if (wildChallenge.reveals.some((reveal) => reveal.playerId === target)) {
    throw illegal('ALREADY_REVEALED', 'That card is already revealed.');
  }
  const truthful = colourOfFace(code) === wildChallenge.colour;
  const reveal: LiarsReveal = { playerId: target, code, verdict: truthful ? 'truth' : 'lie' };
  const withReveal: LiarsTable = {
    ...table,
    reveal,
    wildChallenge: { ...wildChallenge, reveals: [...wildChallenge.reveals, reveal] },
  };
  if (truthful) return finishWildChallenge(withReveal, ['wild-challenge-truth'], target);
  const returned = dealTo(
    setHand(withReveal, target, [...handOf(withReveal, target), code]),
    target,
    CHALLENGER_DRAW_COUNT,
    randomBelow
  );
  const caughtEffects: UnoEffect[] = ['wild-challenge-caught', ...reshuffleEffects(returned.reshuffled)];
  const everyoneChecked = Object.keys(wildChallenge.responses).every(
    (id) => id === target || wildChallenge.reveals.some((entry) => entry.playerId === id)
  );
  if (everyoneChecked) return finishWildChallenge(returned.table, caughtEffects, target);
  return outcome(returned.table, caughtEffects, target);
}

function runLiarsAction(
  table: LiarsTable,
  playerId: string,
  action: LiarsAction,
  randomBelow: RandomBelow
): Outcome {
  switch (action.type) {
    case 'play':
      return playAction(table, playerId, action);
    case 'draw':
      return drawAction(table, playerId, randomBelow);
    case 'pass':
      return passAction(table, playerId);
    case 'challenge':
      return challengeAction(table, playerId, randomBelow);
    case 'accept':
      return acceptAction(table, playerId, randomBelow);
    case 'catch':
      return catchAction(table, playerId, randomBelow);
    case 'answer-wild-challenge':
      return answerWildChallenge(table, playerId, action.card);
    case 'reveal-wild-challenge':
      return revealWildChallenge(table, playerId, action.target, randomBelow);
  }
}

export function applyLiarsAction(
  table: LiarsTable,
  playerId: string,
  action: LiarsAction,
  randomBelow: RandomBelow
): LiarsTable {
  assertSeated(table, playerId);
  if (isLiarsRoundOver(table)) throw illegal('ROUND_OVER', 'This round is over.');
  if (table.wildChallenge && !WILD_CHALLENGE_ACTIONS.includes(action.type)) {
    throw illegal('WILD_CHALLENGE_IN_PROGRESS', "Finish the Wild Liar's Challenge first.");
  }
  const base: LiarsTable = {
    ...table,
    reveal: null,
    caughtWindow: action.type === 'catch' ? table.caughtWindow : null,
  };
  const result = runLiarsAction(base, playerId, action, randomBelow);
  const event: UnoEvent = {
    seq: table.moveCount + 1,
    kind: action.type,
    playerId,
    otherPlayerId: result.otherPlayerId,
    effects: result.effects,
  };
  return {
    ...result.table,
    winnerId: result.table.winnerIds[0] ?? null,
    moveCount: table.moveCount + 1,
    lastEvent: event,
  };
}
