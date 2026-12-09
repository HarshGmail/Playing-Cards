import { wildCode } from '../core/cards';
import {
  colouredActionCodes,
  liarsCodeOf,
  regularNumberCodes,
  WILD_LIARS_CHALLENGE,
} from './cards';

export const LIARS_HAND_SIZE = 7;

const COPIES_OF_EACH_LIARS_ACTION = 2;
const COPIES_OF_WILD_DRAW_FOUR = 2;
const COPIES_OF_WILD_LIARS_CHALLENGE = 6;

function copies(code: string, count: number): string[] {
  return Array.from({ length: count }, () => code);
}

export function buildLiarsDeck(): string[] {
  const regularNumbers = regularNumberCodes();
  const liarsNumbers = regularNumbers.map(liarsCodeOf);
  const liarsActions = colouredActionCodes().flatMap((code) =>
    copies(liarsCodeOf(code), COPIES_OF_EACH_LIARS_ACTION)
  );
  return [
    ...regularNumbers,
    ...liarsNumbers,
    ...liarsActions,
    ...copies(liarsCodeOf(wildCode('wild-draw-four')), COPIES_OF_WILD_DRAW_FOUR),
    ...copies(WILD_LIARS_CHALLENGE, COPIES_OF_WILD_LIARS_CHALLENGE),
  ];
}
