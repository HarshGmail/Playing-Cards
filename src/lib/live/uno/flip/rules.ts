import { colourOfCode, type UnoCard } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import type { UnoDrawPenalty, UnoPlayContext, UnoVariantRules } from '../core/types';
import { buildFlipDeck, FLIP_HAND_SIZE } from './deck';
import { flipDemoScenario } from './demoScenario';
import { UNO_FLIP_LIVE_OPTIONS } from './options';
import { flipHandScore } from './scoring';

const DRAW_ONE_PENALTY: UnoDrawPenalty = { amount: 1, challengeable: false, stackable: false };
const DRAW_FIVE_PENALTY: UnoDrawPenalty = { amount: 5, challengeable: false, stackable: false };
const WILD_DRAW_TWO_PENALTY: UnoDrawPenalty = { amount: 2, challengeable: true, stackable: false };
const WILD_DRAW_COLOR_PENALTY: UnoDrawPenalty = {
  amount: 0,
  challengeable: true,
  stackable: false,
  drawsUntilColour: true,
};

function holdsColour(hand: readonly string[], colour: UnoPlayContext['activeColour']): boolean {
  return hand.some((code) => colourOfCode(code) === colour);
}

function isColourBoundWild(card: UnoCard): boolean {
  return card.kind === 'wild-draw-two' || card.kind === 'wild-draw-color';
}

function isLegalFlipPlay(card: UnoCard, context: UnoPlayContext): boolean {
  if (card.kind === 'wild') return true;
  if (isColourBoundWild(card)) return !holdsColour(context.hand, context.activeColour);
  return matchesOpenCard(card, context.openCard, context.activeColour);
}

function flipPenaltyFor(card: UnoCard): UnoDrawPenalty | null {
  if (card.kind === 'draw-one') return DRAW_ONE_PENALTY;
  if (card.kind === 'draw-five') return DRAW_FIVE_PENALTY;
  if (card.kind === 'wild-draw-two') return WILD_DRAW_TWO_PENALTY;
  if (card.kind === 'wild-draw-color') return WILD_DRAW_COLOR_PENALTY;
  return null;
}

export const unoFlipRules: UnoVariantRules = {
  key: 'uno-flip',
  options: UNO_FLIP_LIVE_OPTIONS,
  handSize: FLIP_HAND_SIZE,
  buildDeck: buildFlipDeck,
  isLegalPlay: isLegalFlipPlay,
  penaltyFor: flipPenaltyFor,
  isOut: (hand) => hand.length === 0,
  canOpenWith: (card) => card.kind !== 'wild-draw-two' && card.kind !== 'flip',
  scoreHand: flipHandScore,
  demoScenario: flipDemoScenario,
};
