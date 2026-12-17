import type { LiveSpectatorView } from '../engine';
import { seatHandsOf, upcomingCardsOf } from '../spectatorView';
import {
  canShowNow,
  isClosedDrawAvailable,
  laidRunOf,
  mustLayRun,
  topCard,
  turnPlayerOf,
} from './rules';
import type { LeastCountSeatView, LeastCountTable, LeastCountTableView } from './table';

function seatViewOf(table: LeastCountTable, playerId: string): LeastCountSeatView {
  return {
    playerId,
    cardCount: table.hands[playerId].length,
    laidRun: laidRunOf(table, playerId),
  };
}

function seatedViewerOf(table: LeastCountTable, viewerId: string | null): string | null {
  if (viewerId === null) return null;
  return table.seats.includes(viewerId) ? viewerId : null;
}

function knowsTiplu(table: LeastCountTable, viewer: string | null): boolean {
  if (table.reveal) return true;
  return viewer !== null && table.tipluSeenBy.includes(viewer);
}

export function viewLeastCountTable(
  table: LeastCountTable,
  viewerId: string | null
): LeastCountTableView {
  const viewer = seatedViewerOf(table, viewerId);
  const myTurn = viewer !== null && table.reveal === null && turnPlayerOf(table) === viewer;
  const drawing = myTurn && table.stage === 'draw';
  const discarding = myTurn && table.stage === 'discard';
  const tiplu = knowsTiplu(table, viewer);
  return {
    round: table.round,
    dealNumber: table.dealNumber,
    seats: table.seats.map((playerId) => seatViewOf(table, playerId)),
    firstPlayerId: table.seats[table.firstSeat],
    turnPlayerId: table.reveal ? null : turnPlayerOf(table),
    stage: table.stage,
    openCard: topCard(table.openPile),
    openPileCount: table.openPile.length,
    closedCount: table.closedDeck.length,
    tipluCard: tiplu ? table.tiplu : null,
    wildRank: tiplu ? table.tipluRank : null,
    myHand: viewer === null ? null : [...table.hands[viewer]],
    canPickOpen: drawing && topCard(table.openPile) !== null,
    canDrawClosed: drawing && isClosedDrawAvailable(table.closedDeck, table.openPile),
    canLayRun: viewer !== null && discarding && laidRunOf(table, viewer) === null,
    canDiscard: viewer !== null && discarding && !mustLayRun(table, viewer),
    canShow: myTurn && canShowNow(table),
    lastEvent: table.lastEvent,
    reveal: table.reveal,
  };
}

export function viewLeastCountSpectator(table: LeastCountTable): LiveSpectatorView<LeastCountTableView> {
  return {
    ...viewLeastCountTable(table, null),
    allHands: seatHandsOf(table.seats, (playerId) => table.hands[playerId]),
    upcomingCards: upcomingCardsOf(table.closedDeck),
  };
}
