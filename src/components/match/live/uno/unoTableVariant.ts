import type { ComponentType } from 'react';
import { CLASSIC_HAND_SIZE } from '@/lib/live/uno/classic/deck';
import { handPoints, parseUnoCard, type UnoCard, type UnoColour } from '@/lib/live/uno/core/cards';
import type { UnoSide } from '@/lib/live/uno/core/faces';
import type { UnoAction, UnoSeatView, UnoTableView } from '@/lib/live/uno/core/types';
import { FLIP_HAND_SIZE } from '@/lib/live/uno/flip/deck';
import { flipHandScore } from '@/lib/live/uno/flip/scoring';
import { NO_MERCY_HAND_SIZE } from '@/lib/live/uno/noMercy/rules';
import UnoSideBadge from './flip/UnoSideBadge';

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
  handSize: number;
  colourChoiceTitle: string;
  colourChoiceAction: (colour: UnoColour) => UnoAction;
  drawnHint: string;
  stackHint: string | null;
  swapsHands: boolean;
  hasSides: boolean;
  pointsOf(hand: readonly string[], side: UnoSide): number;
  SideBadge?: ComponentType<UnoSideBadgeProps>;
}

const CHOOSE_START_COLOUR_TITLE = 'Choose the colour to start with';

const choosesStartColour = (colour: UnoColour): UnoAction => ({ type: 'choose-colour', colour });

const cardsOf = (codes: readonly string[]): UnoCard[] =>
  codes.flatMap((code) => {
    const card = parseUnoCard(code);
    return card ? [card] : [];
  });

export const CLASSIC_UNO_TABLE_VARIANT: UnoTableVariant = {
  handSize: CLASSIC_HAND_SIZE,
  colourChoiceTitle: CHOOSE_START_COLOUR_TITLE,
  colourChoiceAction: choosesStartColour,
  drawnHint: 'Play it or pass.',
  stackHint: null,
  swapsHands: false,
  hasSides: false,
  pointsOf: (hand) => handPoints(hand),
};

export const NO_MERCY_UNO_TABLE_VARIANT: UnoTableVariant = {
  handSize: NO_MERCY_HAND_SIZE,
  colourChoiceTitle: 'Name the colour the roulette hunts for',
  colourChoiceAction: (colour) => ({ type: 'name-colour', colour }),
  drawnHint: 'You must play it now.',
  stackHint: 'Stack a Draw card of equal or higher value, or draw the penalty.',
  swapsHands: true,
  hasSides: false,
  pointsOf: (hand) => handPoints(hand),
};

export const FLIP_UNO_TABLE_VARIANT: UnoTableVariant = {
  handSize: FLIP_HAND_SIZE,
  colourChoiceTitle: CHOOSE_START_COLOUR_TITLE,
  colourChoiceAction: choosesStartColour,
  drawnHint: 'Play it or pass.',
  stackHint: null,
  swapsHands: false,
  hasSides: true,
  SideBadge: UnoSideBadge,
  pointsOf: (hand, side) => flipHandScore(cardsOf(hand), side),
};
