import type { LiveSpectatorView } from '../../engine';
import { visibleFaceOf } from '../core/faces';
import { handOf, sideOf } from '../core/table';
import { unoSpectatorExtrasOf, viewForUnoPlayer } from '../core/view';
import type { UnoSeatView, UnoTable, UnoTableView } from '../core/types';
import { unoFlipRules } from './rules';

export interface UnoFlipSeatView extends UnoSeatView {
  visibleFaces: string[] | null;
}

export interface UnoFlipTableView extends Omit<UnoTableView, 'seats'> {
  seats: UnoFlipSeatView[];
  drawPileTop: string | null;
}

export function viewForFlipPlayer(table: UnoTable, viewerId: string | null): UnoFlipTableView {
  const core = viewForUnoPlayer(unoFlipRules, table, viewerId);
  const viewer = viewerId !== null && table.seats.includes(viewerId) ? viewerId : null;
  const side = sideOf(table);
  return {
    ...core,
    seats: core.seats.map((seat) => ({
      ...seat,
      visibleFaces:
        seat.playerId === viewer
          ? null
          : handOf(table, seat.playerId).map((code) => visibleFaceOf(code, side)),
    })),
    drawPileTop: table.drawPile.length > 0 ? visibleFaceOf(table.drawPile[0], side) : null,
  };
}

export function viewForFlipSpectator(table: UnoTable): LiveSpectatorView<UnoFlipTableView> {
  return { ...viewForFlipPlayer(table, null), ...unoSpectatorExtrasOf(table) };
}
