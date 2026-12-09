import { CLASSIC_HAND_SIZE } from '@/lib/live/uno/classic/deck';
import type { UnoColour } from '@/lib/live/uno/core/cards';
import type { UnoAction } from '@/lib/live/uno/core/types';
import { NO_MERCY_HAND_SIZE } from '@/lib/live/uno/noMercy/rules';

export interface UnoTableVariant {
  handSize: number;
  colourChoiceTitle: string;
  colourChoiceAction: (colour: UnoColour) => UnoAction;
  drawnHint: string;
  stackHint: string | null;
  swapsHands: boolean;
}

export const CLASSIC_UNO_TABLE_VARIANT: UnoTableVariant = {
  handSize: CLASSIC_HAND_SIZE,
  colourChoiceTitle: 'Choose the colour to start with',
  colourChoiceAction: (colour) => ({ type: 'choose-colour', colour }),
  drawnHint: 'Play it or pass.',
  stackHint: null,
  swapsHands: false,
};

export const NO_MERCY_UNO_TABLE_VARIANT: UnoTableVariant = {
  handSize: NO_MERCY_HAND_SIZE,
  colourChoiceTitle: 'Name the colour the roulette hunts for',
  colourChoiceAction: (colour) => ({ type: 'name-colour', colour }),
  drawnHint: 'You must play it now.',
  stackHint: 'Stack a Draw card of equal or higher value, or draw the penalty.',
  swapsHands: true,
};
