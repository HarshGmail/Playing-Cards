import type { LiveSpectatorView } from '../../engine';
import { parseUnoCard, type UnoCard } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import { currentPlayerId, handOf, openCardOf } from '../core/table';
import type { UnoOptionsView, UnoTableView } from '../core/types';
import { unoSpectatorExtrasOf } from '../core/view';
import { drawValueOf, drawValueOfKind } from './rules';
import { isEliminated } from './seats';
import type { NoMercyTable } from './types';

function canPlayNow(table: NoMercyTable, card: UnoCard): boolean {
  if (table.penalty) {
    const value = drawValueOf(card);
    return value !== null && value >= (drawValueOfKind(table.penalty.source) ?? 0);
  }
  return matchesOpenCard(card, openCardOf(table), table.activeColour);
}

function playableCodesFor(table: NoMercyTable, viewerId: string | null): string[] {
  if (viewerId === null || table.winnerId !== null || table.colourChoice !== null) return [];
  if (currentPlayerId(table) !== viewerId) return [];
  const hand = handOf(table, viewerId);
  const candidates = table.drawn ? hand.filter((code) => code === table.drawn?.code) : hand;
  return candidates.filter((code) => {
    const card = parseUnoCard(code);
    return card !== null && canPlayNow(table, card);
  });
}

function optionsFor(table: NoMercyTable, viewerId: string | null, playable: string[]): UnoOptionsView {
  const over = table.winnerId !== null;
  const myTurn = !over && viewerId !== null && table.colourChoice === null && currentPlayerId(table) === viewerId;
  return {
    canChooseColour: !over && viewerId !== null && table.colourChoice === viewerId,
    canPlay: myTurn && playable.length > 0,
    canDraw: myTurn && (table.penalty !== null || (table.drawn === null && playable.length === 0)),
    canPass: false,
    canChallenge: false,
    canCatch:
      !over &&
      viewerId !== null &&
      table.caughtWindow !== null &&
      table.caughtWindow.offenderId !== viewerId,
  };
}

function revealedHandsOf(table: NoMercyTable): Record<string, string[]> {
  return Object.fromEntries(
    table.seats.map((playerId) => [
      playerId,
      isEliminated(table, playerId) ? (table.eliminated[playerId] ?? []) : handOf(table, playerId),
    ])
  );
}

export function viewForNoMercyPlayer(table: NoMercyTable, viewerId: string | null): UnoTableView {
  const seatedViewer = viewerId !== null && table.seats.includes(viewerId) && !isEliminated(table, viewerId)
    ? viewerId
    : null;
  const over = table.winnerId !== null;
  const playable = playableCodesFor(table, seatedViewer);
  return {
    round: table.round,
    dealNumber: table.dealNumber,
    moveCount: table.moveCount,
    seats: table.seats.map((playerId) => ({
      playerId,
      cardCount: handOf(table, playerId).length,
      saidUno: table.unoCalled.includes(playerId),
      eliminated: isEliminated(table, playerId),
    })),
    turnPlayerId: over ? null : currentPlayerId(table),
    direction: table.direction,
    activeColour: table.activeColour,
    openCard: table.discardPile[table.discardPile.length - 1],
    drawPileCount: table.drawPile.length,
    colourChoicePlayerId: table.colourChoice,
    penalty: table.penalty
      ? { targetId: table.penalty.targetId, amount: table.penalty.amount, source: table.penalty.source }
      : null,
    caughtOffenderId: table.caughtWindow?.offenderId ?? null,
    drawnCard: seatedViewer !== null && table.drawn?.playerId === seatedViewer ? table.drawn.code : null,
    hand: seatedViewer ? handOf(table, seatedViewer) : [],
    playable,
    options: optionsFor(table, seatedViewer, playable),
    winnerId: table.winnerId,
    revealedHands: over ? revealedHandsOf(table) : null,
    lastEvent: table.lastEvent,
  };
}

export function viewForNoMercySpectator(table: NoMercyTable): LiveSpectatorView<UnoTableView> {
  return { ...viewForNoMercyPlayer(table, null), ...unoSpectatorExtrasOf(table) };
}
