import { isWildKind, type UnoCard, type UnoCardKind } from '../core/cards';

export const NO_MERCY_HAND_SIZE = 7;
export const ELIMINATION_HAND_SIZE = 25;

const SEVEN_VALUE = 7;
const ZERO_VALUE = 0;

const DRAW_VALUES: Partial<Record<UnoCardKind, number>> = {
  'draw-two': 2,
  'draw-four': 4,
  'wild-reverse-draw-four': 4,
  'wild-draw-six': 6,
  'wild-draw-ten': 10,
};

const DRAW_EFFECTS: Partial<Record<UnoCardKind, 'draw-two' | 'draw-four' | 'wild-reverse-draw-four' | 'wild-draw-six' | 'wild-draw-ten'>> = {
  'draw-two': 'draw-two',
  'draw-four': 'draw-four',
  'wild-reverse-draw-four': 'wild-reverse-draw-four',
  'wild-draw-six': 'wild-draw-six',
  'wild-draw-ten': 'wild-draw-ten',
};

export function drawValueOfKind(kind: UnoCardKind): number | null {
  return DRAW_VALUES[kind] ?? null;
}

export function drawValueOf(card: UnoCard): number | null {
  return drawValueOfKind(card.kind);
}

export function drawEffectOf(kind: UnoCardKind) {
  return DRAW_EFFECTS[kind] ?? null;
}

export function isSeven(card: UnoCard): boolean {
  return card.kind === 'number' && card.value === SEVEN_VALUE;
}

export function isZero(card: UnoCard): boolean {
  return card.kind === 'number' && card.value === ZERO_VALUE;
}

export function isReverseDrawFour(kind: UnoCardKind): boolean {
  return kind === 'wild-reverse-draw-four';
}

export function choosesOwnColour(kind: UnoCardKind): boolean {
  return isWildKind(kind) && kind !== 'wild-color-roulette';
}
