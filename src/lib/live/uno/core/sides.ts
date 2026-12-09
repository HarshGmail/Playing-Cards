import { otherSide } from './faces';
import { turnPileOver } from './piles';
import { activeCardOf, currentPlayerId, sideOf } from './table';
import type { UnoTable } from './types';

export function turnSidesOver(table: UnoTable): UnoTable {
  const turned: UnoTable = {
    ...table,
    side: otherSide(sideOf(table)),
    drawPile: turnPileOver(table.drawPile),
    discardPile: turnPileOver(table.discardPile),
  };
  const openColour = activeCardOf(turned, turned.discardPile[turned.discardPile.length - 1])?.colour ?? null;
  if (openColour !== null || turned.winnerId !== null) {
    return { ...turned, activeColour: openColour, colourChoice: null };
  }
  return { ...turned, activeColour: null, colourChoice: currentPlayerId(turned) };
}
