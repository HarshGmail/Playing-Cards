import {
  UNO_COLOURS,
  actionCode,
  numberCode,
  wildCode,
  type UnoActionKind,
  type UnoWildKind,
} from '../core/cards';

export const NO_MERCY_DECK_SIZE = 168;

const NUMBER_VALUES = Array.from({ length: 10 }, (_, index) => index);
const COPIES_OF_EACH_NUMBER = 2;
const COLOURED_ACTIONS: UnoActionKind[] = [
  'draw-two',
  'draw-four',
  'skip',
  'skip-everyone',
  'reverse',
  'discard-all',
];
const COPIES_OF_EACH_COLOURED_ACTION = 2;
const WILD_KINDS: UnoWildKind[] = [
  'wild-reverse-draw-four',
  'wild-draw-six',
  'wild-draw-ten',
  'wild-color-roulette',
];
const COPIES_OF_EACH_WILD = 10;

function copies(code: string, count: number): string[] {
  return Array.from({ length: count }, () => code);
}

export function buildNoMercyDeck(): string[] {
  const colouredCards = UNO_COLOURS.flatMap((colour) => [
    ...NUMBER_VALUES.flatMap((value) => copies(numberCode(colour, value), COPIES_OF_EACH_NUMBER)),
    ...COLOURED_ACTIONS.flatMap((kind) => copies(actionCode(colour, kind), COPIES_OF_EACH_COLOURED_ACTION)),
  ]);
  const wildCards = WILD_KINDS.flatMap((kind) => copies(wildCode(kind), COPIES_OF_EACH_WILD));
  return [...colouredCards, ...wildCards];
}
