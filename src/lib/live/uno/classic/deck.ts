import { UNO_COLOURS, actionCode, numberCode, wildCode } from '../core/cards';

export const CLASSIC_HAND_SIZE = 7;

const NUMBER_VALUES = Array.from({ length: 9 }, (_, index) => index + 1);
const COLOURED_ACTIONS = ['draw-two', 'reverse', 'skip'] as const;
const COPIES_OF_EACH_NUMBER = 2;
const COPIES_OF_EACH_COLOURED_ACTION = 2;
const COPIES_OF_EACH_WILD = 4;
const COPIES_OF_EACH_WILD_DRAW_FOUR = 4;

function copies(code: string, count: number): string[] {
  return Array.from({ length: count }, () => code);
}

export function buildClassicDeck(): string[] {
  const colouredCards = UNO_COLOURS.flatMap((colour) => [
    numberCode(colour, 0),
    ...NUMBER_VALUES.flatMap((value) => copies(numberCode(colour, value), COPIES_OF_EACH_NUMBER)),
    ...COLOURED_ACTIONS.flatMap((kind) =>
      copies(actionCode(colour, kind), COPIES_OF_EACH_COLOURED_ACTION)
    ),
  ]);
  return [
    ...colouredCards,
    ...copies(wildCode('wild'), COPIES_OF_EACH_WILD),
    ...copies(wildCode('wild-draw-four'), COPIES_OF_EACH_WILD_DRAW_FOUR),
  ];
}
