import { currentPlayerId, handOf } from '../core/table';
import type { UnoOptionsView } from '../core/types';
import { unoSpectatorExtrasOf } from '../core/view';
import { isLiarsCardCode } from './cards';
import { isPlayableNow, isLiarsRoundOver } from './state';
import type {
  LiarsFaceDownView,
  LiarsOptionsView,
  LiarsSpectatorView,
  LiarsTable,
  LiarsTableView,
  LiarsWildChallengeView,
} from './types';

function isMyTurnToPlay(table: LiarsTable, viewerId: string | null): boolean {
  return (
    viewerId !== null &&
    !isLiarsRoundOver(table) &&
    table.wildChallenge === null &&
    table.claim?.goingOut !== true &&
    currentPlayerId(table) === viewerId
  );
}

function playableCodesFor(table: LiarsTable, viewerId: string | null): string[] {
  if (viewerId === null || !isMyTurnToPlay(table, viewerId) || table.penalty !== null) return [];
  const hand = handOf(table, viewerId);
  const candidates = table.drawn ? hand.filter((code) => code === table.drawn?.code) : hand;
  return candidates.filter((code) => isPlayableNow(code, table));
}

function wildChallengeView(table: LiarsTable): LiarsWildChallengeView | null {
  const wildChallenge = table.wildChallenge;
  if (!wildChallenge) return null;
  const answeredIds = Object.keys(wildChallenge.responses);
  return {
    chooserId: wildChallenge.chooserId,
    colour: wildChallenge.colour,
    answeredIds,
    awaitingIds: table.seats.filter(
      (playerId) => playerId !== wildChallenge.chooserId && !answeredIds.includes(playerId)
    ),
    reveals: wildChallenge.reveals,
  };
}

function optionsFor(table: LiarsTable, viewerId: string | null, playableCount: number): LiarsOptionsView {
  const over = isLiarsRoundOver(table);
  const seated = viewerId !== null && table.seats.includes(viewerId);
  const myTurn = isMyTurnToPlay(table, viewerId);
  const claim = table.claim;
  const wildChallenge = table.wildChallenge;
  const base: UnoOptionsView = {
    canChooseColour: false,
    canPlay: myTurn && playableCount > 0,
    canDraw: myTurn && (table.penalty !== null || table.drawn === null),
    canPass: myTurn && table.drawn !== null,
    canChallenge: !over && seated && claim !== null && claim.playedById !== viewerId,
    canCatch: !over && seated && table.caughtWindow !== null && table.caughtWindow.offenderId !== viewerId,
  };
  const awaiting = wildChallengeView(table)?.awaitingIds ?? [];
  const responderCount = table.seats.length - 1;
  return {
    ...base,
    canAccept:
      !over && claim !== null && claim.goingOut && currentPlayerId(table) === viewerId,
    canAnswer: wildChallenge !== null && seated && awaiting.includes(viewerId as string),
    canReveal:
      wildChallenge !== null &&
      viewerId === wildChallenge.chooserId &&
      awaiting.length === 0 &&
      wildChallenge.reveals.length < responderCount,
  };
}

export function viewForLiarsPlayer(table: LiarsTable, viewerId: string | null): LiarsTableView {
  const viewer = viewerId !== null && table.seats.includes(viewerId) ? viewerId : null;
  const over = isLiarsRoundOver(table);
  const playable = playableCodesFor(table, viewer);
  const claim = table.claim;
  return {
    round: table.round,
    dealNumber: table.dealNumber,
    moveCount: table.moveCount,
    seats: table.seats.map((playerId) => ({
      playerId,
      cardCount: handOf(table, playerId).length,
      saidUno: table.unoCalled.includes(playerId),
    })),
    turnPlayerId: over ? null : currentPlayerId(table),
    direction: table.direction,
    activeColour: table.activeColour,
    openCard: table.openFace,
    openHidden: table.openHidden,
    openLiar: !table.openHidden && isLiarsCardCode(table.discardPile[table.discardPile.length - 1]),
    drawPileCount: table.drawPile.length,
    colourChoicePlayerId: null,
    penalty: table.penalty
      ? { targetId: table.penalty.targetId, amount: table.penalty.amount, source: table.penalty.source }
      : null,
    caughtOffenderId: table.caughtWindow?.offenderId ?? null,
    drawnCard: viewer !== null && table.drawn?.playerId === viewer ? table.drawn.code : null,
    hand: viewer ? handOf(table, viewer) : [],
    playable,
    options: optionsFor(table, viewer, playable.length),
    winnerId: over ? table.winnerId : null,
    winnerIds: over ? table.winnerIds : [],
    revealedHands: over
      ? Object.fromEntries(table.seats.map((playerId) => [playerId, handOf(table, playerId)]))
      : null,
    lastEvent: table.lastEvent,
    claim: claim
      ? { playedById: claim.playedById, claimedCode: claim.claimedCode, goingOut: claim.goingOut }
      : null,
    reveal: table.reveal,
    wildChallenge: wildChallengeView(table),
  };
}

function faceDownOf(table: LiarsTable): LiarsFaceDownView | null {
  if (!table.openHidden) return null;
  return {
    claimedCode: table.openFace,
    actualCode: table.discardPile[table.discardPile.length - 1],
  };
}

export function viewForLiarsSpectator(table: LiarsTable): LiarsSpectatorView {
  return {
    ...viewForLiarsPlayer(table, null),
    ...unoSpectatorExtrasOf(table),
    openFaceDown: faceDownOf(table),
  };
}
