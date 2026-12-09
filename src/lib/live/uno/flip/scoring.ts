import type { UnoCard, UnoCardKind } from '../core/cards';
import type { UnoSide } from '../core/faces';

const LIGHT_SIDE_POINTS: Partial<Record<UnoCardKind, number>> = {
  'draw-one': 10,
  reverse: 20,
  skip: 20,
  flip: 20,
  wild: 40,
  'wild-draw-two': 50,
};

const DARK_SIDE_POINTS: Partial<Record<UnoCardKind, number>> = {
  'draw-five': 20,
  reverse: 20,
  'skip-everyone': 30,
  flip: 20,
  wild: 40,
  'wild-draw-color': 60,
};

const POINTS_BY_SIDE: Record<UnoSide, Partial<Record<UnoCardKind, number>>> = {
  light: LIGHT_SIDE_POINTS,
  dark: DARK_SIDE_POINTS,
};

export function flipCardPoints(card: UnoCard, side: UnoSide): number {
  if (card.kind === 'number') return card.value ?? 0;
  return POINTS_BY_SIDE[side][card.kind] ?? 0;
}

export function flipHandScore(cards: readonly UnoCard[], side: UnoSide): number {
  return cards.reduce((total, card) => total + flipCardPoints(card, side), 0);
}
