import type { UnoSide } from './faces';

export const UNO_COLOURS = ['red', 'yellow', 'green', 'blue'] as const;

export const UNO_DARK_COLOURS = ['pink', 'teal', 'orange', 'purple'] as const;

export const UNO_ALL_COLOURS = [...UNO_COLOURS, ...UNO_DARK_COLOURS] as const;

export type UnoLightColour = (typeof UNO_COLOURS)[number];

export type UnoDarkColour = (typeof UNO_DARK_COLOURS)[number];

export type UnoColour = (typeof UNO_ALL_COLOURS)[number];

export const UNO_PALETTES: Record<UnoSide, readonly UnoColour[]> = {
  light: UNO_COLOURS,
  dark: UNO_DARK_COLOURS,
};

export type UnoCardKind =
  | 'number'
  | 'draw-one'
  | 'draw-two'
  | 'draw-four'
  | 'draw-five'
  | 'reverse'
  | 'skip'
  | 'skip-everyone'
  | 'discard-all'
  | 'flip'
  | 'wild'
  | 'wild-draw-two'
  | 'wild-draw-four'
  | 'wild-draw-color'
  | 'wild-reverse-draw-four'
  | 'wild-draw-six'
  | 'wild-draw-ten'
  | 'wild-color-roulette';

export type UnoActionKind =
  | 'draw-one'
  | 'draw-two'
  | 'draw-four'
  | 'draw-five'
  | 'reverse'
  | 'skip'
  | 'discard-all'
  | 'skip-everyone'
  | 'flip';

export type UnoWildKind =
  | 'wild'
  | 'wild-draw-two'
  | 'wild-draw-four'
  | 'wild-draw-color'
  | 'wild-reverse-draw-four'
  | 'wild-draw-six'
  | 'wild-draw-ten'
  | 'wild-color-roulette';

export interface UnoCard {
  kind: UnoCardKind;
  colour: UnoColour | null;
  value: number | null;
}

export const ACTION_CARD_POINTS = 20;
export const WILD_CARD_POINTS = 50;

const COLOUR_LETTER: Record<UnoColour, string> = {
  red: 'R',
  yellow: 'Y',
  green: 'G',
  blue: 'B',
  pink: 'P',
  teal: 'T',
  orange: 'O',
  purple: 'U',
};

const ACTION_LETTER: Record<UnoActionKind, string> = {
  'draw-one': 'I',
  'draw-two': 'D',
  'draw-four': 'F',
  'draw-five': 'V',
  reverse: 'R',
  skip: 'S',
  'discard-all': 'A',
  'skip-everyone': 'E',
  flip: 'K',
};

const WILD_CODE: Record<UnoWildKind, string> = {
  wild: 'W',
  'wild-draw-two': 'W2',
  'wild-draw-four': 'W4',
  'wild-draw-color': 'WD',
  'wild-reverse-draw-four': 'WR4',
  'wild-draw-six': 'W6',
  'wild-draw-ten': 'W10',
  'wild-color-roulette': 'WC',
};

const NUMBER_CODE_PATTERN = /^([RYGBPTOU])([0-9])$/;

const ACTION_CODE_PATTERN = /^([RYGBPTOU])([IDFVRSAEK])$/;

const WILD_KINDS = Object.keys(WILD_CODE) as UnoWildKind[];

const ACTION_KINDS = Object.keys(ACTION_LETTER) as UnoActionKind[];

const COLOUR_BY_LETTER = new Map<string, UnoColour>(
  UNO_ALL_COLOURS.map((colour) => [COLOUR_LETTER[colour], colour])
);

const ACTION_KIND_BY_LETTER = new Map<string, UnoActionKind>(
  ACTION_KINDS.map((kind) => [ACTION_LETTER[kind], kind])
);

const WILD_KIND_BY_CODE = new Map<string, UnoWildKind>(
  WILD_KINDS.map((kind) => [WILD_CODE[kind], kind])
);

export function numberCode(colour: UnoColour, value: number): string {
  return `${COLOUR_LETTER[colour]}${value}`;
}

export function actionCode(colour: UnoColour, kind: UnoActionKind): string {
  return `${COLOUR_LETTER[colour]}${ACTION_LETTER[kind]}`;
}

export function wildCode(kind: UnoWildKind): string {
  return WILD_CODE[kind];
}

export function unoCardCode(card: UnoCard): string {
  if (card.colour === null) return WILD_CODE[card.kind as UnoWildKind];
  if (card.kind === 'number') return numberCode(card.colour, card.value ?? 0);
  return actionCode(card.colour, card.kind as UnoActionKind);
}

export function parseUnoCard(code: string): UnoCard | null {
  const numberMatch = NUMBER_CODE_PATTERN.exec(code);
  if (numberMatch) {
    return {
      kind: 'number',
      colour: COLOUR_BY_LETTER.get(numberMatch[1]) ?? null,
      value: Number(numberMatch[2]),
    };
  }
  const actionMatch = ACTION_CODE_PATTERN.exec(code);
  if (actionMatch) {
    return {
      kind: ACTION_KIND_BY_LETTER.get(actionMatch[2]) ?? 'skip',
      colour: COLOUR_BY_LETTER.get(actionMatch[1]) ?? null,
      value: null,
    };
  }
  const wildKind = WILD_KIND_BY_CODE.get(code);
  return wildKind ? { kind: wildKind, colour: null, value: null } : null;
}

export function isUnoCardCode(code: string): boolean {
  return parseUnoCard(code) !== null;
}

export function isWildKind(kind: UnoCardKind): kind is UnoWildKind {
  return (WILD_KINDS as UnoCardKind[]).includes(kind);
}

export function isActionKind(kind: UnoCardKind): kind is UnoActionKind {
  return (ACTION_KINDS as UnoCardKind[]).includes(kind);
}

export function colourOfCode(code: string): UnoColour | null {
  return parseUnoCard(code)?.colour ?? null;
}

export function cardPoints(card: UnoCard): number {
  if (card.kind === 'number') return card.value ?? 0;
  return isWildKind(card.kind) ? WILD_CARD_POINTS : ACTION_CARD_POINTS;
}

export function handPoints(codes: readonly string[]): number {
  return codes.reduce((total, code) => {
    const card = parseUnoCard(code);
    return card ? total + cardPoints(card) : total;
  }, 0);
}
