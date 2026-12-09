import {
  actionCode,
  numberCode,
  parseUnoCard,
  UNO_COLOURS,
  wildCode,
  type UnoCard,
  type UnoColour,
} from '../core/cards';

export const LIARS_PREFIX = 'L';
export const WILD_LIARS_CHALLENGE = 'WL';
export const WILD_DRAW_FOUR_CODE = wildCode('wild-draw-four');

const NUMBER_VALUES = Array.from({ length: 10 }, (_, index) => index);
const COLOURED_ACTION_KINDS = ['draw-two', 'reverse', 'skip'] as const;

export function isWildLiarsChallenge(code: string): boolean {
  return code === WILD_LIARS_CHALLENGE;
}

export function isLiarsCardCode(code: string): boolean {
  return code.startsWith(LIARS_PREFIX) && parseUnoCard(code.slice(LIARS_PREFIX.length)) !== null;
}

export function isLiarsDeckCode(code: string): boolean {
  return isLiarsCardCode(code) || isWildLiarsChallenge(code) || parseUnoCard(code) !== null;
}

export function plainCodeOf(code: string): string {
  return isLiarsCardCode(code) ? code.slice(LIARS_PREFIX.length) : code;
}

export function liarsCodeOf(plainCode: string): string {
  return `${LIARS_PREFIX}${plainCode}`;
}

export function faceCardOf(code: string): UnoCard | null {
  if (isWildLiarsChallenge(code)) return { kind: 'wild', colour: null, value: null };
  return parseUnoCard(plainCodeOf(code));
}

export function isNumberFace(code: string): boolean {
  return faceCardOf(code)?.kind === 'number';
}

export function colourOfFace(code: string): UnoColour | null {
  return faceCardOf(code)?.colour ?? null;
}

export function regularNumberCodes(): string[] {
  return UNO_COLOURS.flatMap((colour) => NUMBER_VALUES.map((value) => numberCode(colour, value)));
}

export function colouredActionCodes(): string[] {
  return UNO_COLOURS.flatMap((colour) =>
    COLOURED_ACTION_KINDS.map((kind) => actionCode(colour, kind))
  );
}

export function allClaimableCodes(): string[] {
  return [...regularNumberCodes(), ...colouredActionCodes(), WILD_DRAW_FOUR_CODE];
}
