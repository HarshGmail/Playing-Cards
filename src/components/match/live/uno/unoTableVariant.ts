import type { ComponentType } from 'react';
import { handPoints } from '@/lib/live/uno/core/cards';
import type { UnoSide } from '@/lib/live/uno/core/faces';
import type { UnoSeatView, UnoTableView } from '@/lib/live/uno/core/types';

export interface UnoSeatSurface extends UnoSeatView {
  visibleFaces?: string[] | null;
}

export interface UnoTableSurface extends Omit<UnoTableView, 'seats'> {
  seats: UnoSeatSurface[];
  drawPileTop?: string | null;
}

export interface UnoSideBadgeProps {
  side: UnoSide;
}

export interface UnoTableVariant {
  hasSides: boolean;
  pointsOf(hand: readonly string[], side: UnoSide): number;
  SideBadge?: ComponentType<UnoSideBadgeProps>;
}

export const CLASSIC_UNO_VARIANT: UnoTableVariant = {
  hasSides: false,
  pointsOf: (hand) => handPoints(hand),
};
