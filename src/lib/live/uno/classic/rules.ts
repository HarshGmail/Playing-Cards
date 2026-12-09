import { cardPoints, colourOfCode, type UnoCard } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import type { UnoDrawPenalty, UnoPlayContext, UnoVariantRules } from '../core/types';
import { buildClassicDeck, CLASSIC_HAND_SIZE } from './deck';
import { classicDemoScenario } from './demoScenario';
import { UNO_CLASSIC_LIVE_OPTIONS } from './options';

const DRAW_TWO_PENALTY: UnoDrawPenalty = { amount: 2, challengeable: false, stackable: false };
const WILD_DRAW_FOUR_PENALTY: UnoDrawPenalty = { amount: 4, challengeable: true, stackable: false };

function holdsColour(hand: readonly string[], colour: UnoPlayContext['activeColour']): boolean {
  return hand.some((code) => colourOfCode(code) === colour);
}

function isLegalClassicPlay(card: UnoCard, context: UnoPlayContext): boolean {
  if (card.kind === 'wild') return true;
  if (card.kind === 'wild-draw-four') return !holdsColour(context.hand, context.activeColour);
  return matchesOpenCard(card, context.openCard, context.activeColour);
}

function classicPenaltyFor(card: UnoCard): UnoDrawPenalty | null {
  if (card.kind === 'draw-two') return DRAW_TWO_PENALTY;
  if (card.kind === 'wild-draw-four') return WILD_DRAW_FOUR_PENALTY;
  return null;
}

export const classicUnoRules: UnoVariantRules = {
  key: 'uno',
  options: UNO_CLASSIC_LIVE_OPTIONS,
  handSize: CLASSIC_HAND_SIZE,
  buildDeck: buildClassicDeck,
  isLegalPlay: isLegalClassicPlay,
  penaltyFor: classicPenaltyFor,
  isOut: (hand) => hand.length === 0,
  canOpenWith: (card) => card.kind !== 'wild-draw-four',
  scoreHand: (cards) => cards.reduce((total, card) => total + cardPoints(card), 0),
  demoScenario: classicDemoScenario,
};
