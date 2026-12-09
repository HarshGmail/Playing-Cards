import {
  actionCode,
  numberCode,
  UNO_COLOURS,
  wildCode,
  type UnoActionKind,
  type UnoDarkColour,
  type UnoLightColour,
  type UnoWildKind,
} from '../core/cards';
import { storedCardCode } from '../core/faces';

export const FLIP_HAND_SIZE = 7;

export const FLIP_CARD_COUNT = 112;

export const FLIP_DARK_COLOUR_FOR: Record<UnoLightColour, UnoDarkColour> = {
  red: 'pink',
  yellow: 'teal',
  green: 'orange',
  blue: 'purple',
};

export interface FlipFacePair {
  light: string;
  dark: string;
}

const NUMBER_VALUES = Array.from({ length: 9 }, (_, index) => index + 1);
const COPIES_OF_EACH_NUMBER = 2;
const COPIES_OF_EACH_COLOURED_ACTION = 2;
const COPIES_OF_EACH_WILD = 4;

const COLOURED_ACTION_PAIRS: ReadonlyArray<{ light: UnoActionKind; dark: UnoActionKind }> = [
  { light: 'draw-one', dark: 'draw-five' },
  { light: 'reverse', dark: 'reverse' },
  { light: 'skip', dark: 'skip-everyone' },
  { light: 'flip', dark: 'flip' },
];

const WILD_PAIRS: ReadonlyArray<{ light: UnoWildKind; dark: UnoWildKind }> = [
  { light: 'wild', dark: 'wild' },
  { light: 'wild-draw-two', dark: 'wild-draw-color' },
];

function repeat<T>(count: number, make: () => T): T[] {
  return Array.from({ length: count }, make);
}

function numberFacePairs(): FlipFacePair[] {
  return UNO_COLOURS.flatMap((lightColour) =>
    NUMBER_VALUES.flatMap((value) =>
      repeat(COPIES_OF_EACH_NUMBER, () => ({
        light: numberCode(lightColour, value),
        dark: numberCode(FLIP_DARK_COLOUR_FOR[lightColour], value),
      }))
    )
  );
}

function colouredActionFacePairs(pair: { light: UnoActionKind; dark: UnoActionKind }): FlipFacePair[] {
  return UNO_COLOURS.flatMap((lightColour) =>
    repeat(COPIES_OF_EACH_COLOURED_ACTION, () => ({
      light: actionCode(lightColour, pair.light),
      dark: actionCode(FLIP_DARK_COLOUR_FOR[lightColour], pair.dark),
    }))
  );
}

function wildFacePairs(pair: { light: UnoWildKind; dark: UnoWildKind }): FlipFacePair[] {
  return repeat(COPIES_OF_EACH_WILD, () => ({
    light: wildCode(pair.light),
    dark: wildCode(pair.dark),
  }));
}

export const FLIP_FACE_PAIRS: readonly FlipFacePair[] = [
  ...numberFacePairs(),
  ...COLOURED_ACTION_PAIRS.flatMap(colouredActionFacePairs),
  ...WILD_PAIRS.flatMap(wildFacePairs),
];

export function buildFlipDeck(): string[] {
  return FLIP_FACE_PAIRS.map(({ light, dark }) => storedCardCode(light, dark));
}
