import type { LiveSpectatorView } from '../../engine';
import { seatHandsOf, upcomingCardsOf } from '../../spectatorView';
import { parseUnoCard, type UnoCard } from './cards';
import { activeCodeOf, activeHandOf, currentPlayerId, handOf, openCardOf, sideOf } from './table';
import type {
  UnoOptionsView,
  UnoTable,
  UnoTableView,
  UnoVariantRules,
} from './types';

function canPlayNow(
  rules: UnoVariantRules,
  table: UnoTable,
  hand: readonly string[],
  card: UnoCard
): boolean {
  if (table.penalty) return table.penalty.stackable && card.kind === table.penalty.source;
  return rules.isLegalPlay(card, {
    hand,
    openCard: openCardOf(table),
    activeColour: table.activeColour,
  });
}

function playableCodesFor(rules: UnoVariantRules, table: UnoTable, viewerId: string): string[] {
  if (table.winnerId !== null || table.colourChoice !== null) return [];
  if (currentPlayerId(table) !== viewerId) return [];
  const hand = activeHandOf(table, viewerId);
  const candidates = table.drawn ? [activeCodeOf(table, table.drawn.code)] : hand;
  return candidates.filter((code) => {
    const card = parseUnoCard(code);
    return card !== null && canPlayNow(rules, table, hand, card);
  });
}

function optionsFor(
  table: UnoTable,
  viewerId: string | null,
  playableCount: number
): UnoOptionsView {
  const over = table.winnerId !== null;
  const seated = viewerId !== null && table.seats.includes(viewerId);
  const myTurn = !over && seated && table.colourChoice === null && currentPlayerId(table) === viewerId;
  return {
    canChooseColour: !over && seated && table.colourChoice === viewerId,
    canPlay: myTurn && playableCount > 0,
    canDraw: myTurn && (table.penalty !== null || table.drawn === null),
    canPass: myTurn && table.drawn !== null,
    canChallenge: myTurn && table.penalty?.challengeable === true && table.penalty.targetId === viewerId,
    canCatch: !over && seated && table.caughtWindow !== null && table.caughtWindow.offenderId !== viewerId,
  };
}

export function viewForUnoPlayer(
  rules: UnoVariantRules,
  table: UnoTable,
  viewerId: string | null
): UnoTableView {
  const viewer = viewerId !== null && table.seats.includes(viewerId) ? viewerId : null;
  const playable = viewer ? playableCodesFor(rules, table, viewer) : [];
  const over = table.winnerId !== null;
  return {
    round: table.round,
    dealNumber: table.dealNumber,
    moveCount: table.moveCount,
    side: sideOf(table),
    seats: table.seats.map((playerId) => ({
      playerId,
      cardCount: handOf(table, playerId).length,
      saidUno: table.unoCalled.includes(playerId),
    })),
    turnPlayerId: over ? null : currentPlayerId(table),
    direction: table.direction,
    activeColour: table.activeColour,
    openCard: activeCodeOf(table, table.discardPile[table.discardPile.length - 1]),
    drawPileCount: table.drawPile.length,
    colourChoicePlayerId: table.colourChoice,
    penalty: table.penalty
      ? {
          targetId: table.penalty.targetId,
          amount: table.penalty.amount,
          source: table.penalty.source,
          untilColour: table.penalty.untilColour ?? null,
        }
      : null,
    caughtOffenderId: table.caughtWindow?.offenderId ?? null,
    drawnCard:
      viewer !== null && table.drawn?.playerId === viewer ? activeCodeOf(table, table.drawn.code) : null,
    hand: viewer ? activeHandOf(table, viewer) : [],
    playable,
    options: optionsFor(table, viewer, playable.length),
    winnerId: table.winnerId,
    revealedHands: over
      ? Object.fromEntries(table.seats.map((playerId) => [playerId, activeHandOf(table, playerId)]))
      : null,
    lastEvent: table.lastEvent,
  };
}

export function unoAllHandsOf(table: UnoTable): Record<string, string[]> {
  return seatHandsOf(table.seats, (playerId) => activeHandOf(table, playerId));
}

export function unoSpectatorExtrasOf(table: UnoTable): Pick<LiveSpectatorView<UnoTableView>, 'allHands' | 'upcomingCards'> {
  return {
    allHands: unoAllHandsOf(table),
    upcomingCards: upcomingCardsOf(table.drawPile).map((code) => activeCodeOf(table, code)),
  };
}

export function viewForUnoSpectator(rules: UnoVariantRules, table: UnoTable): LiveSpectatorView<UnoTableView> {
  return { ...viewForUnoPlayer(rules, table, null), ...unoSpectatorExtrasOf(table) };
}
