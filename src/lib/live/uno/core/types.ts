import type { LiveDemoScenario, LiveGameOptionKey } from '../../engine';
import type { LiveGameKey } from '../../gameKeys';
import type { UnoCard, UnoColour, UnoCardKind } from './cards';
import type { UnoSide } from './faces';

export type UnoDirection = 1 | -1;

export type UnoAction =
  | { type: 'play'; card: string; colour?: UnoColour; uno?: boolean; target?: string }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'challenge' }
  | { type: 'catch' }
  | { type: 'choose-colour'; colour: UnoColour }
  | { type: 'name-colour'; colour: UnoColour };

export type UnoActionType = UnoAction['type'];

export type UnoEffect =
  | 'matched-colour'
  | 'matched-number'
  | 'matched-symbol'
  | 'skip'
  | 'skip-everyone'
  | 'reverse'
  | 'draw-one'
  | 'draw-two'
  | 'draw-four'
  | 'draw-five'
  | 'wild'
  | 'wild-draw-two'
  | 'wild-draw-four'
  | 'wild-draw-color'
  | 'wild-reverse-draw-four'
  | 'wild-draw-six'
  | 'wild-draw-ten'
  | 'wild-color-roulette'
  | 'flip'
  | 'uno'
  | 'uno-missed'
  | 'caught'
  | 'challenge-guilty'
  | 'challenge-innocent'
  | 'drew-playable'
  | 'drew-unplayable'
  | 'drew-penalty'
  | 'passed'
  | 'colour-chosen'
  | 'reshuffle'
  | 'went-out'
  | 'discard-all'
  | 'seven-swap'
  | 'zero-pass'
  | 'stacked'
  | 'roulette-named'
  | 'roulette-hit'
  | 'eliminated'
  | 'face-down'
  | 'claim-stood'
  | 'challenge-truth'
  | 'challenge-lie'
  | 'challenge-regular'
  | 'hands-passed'
  | 'hands-swapped'
  | 'wild-challenge'
  | 'wild-challenge-answered'
  | 'wild-challenge-caught'
  | 'wild-challenge-truth';

export interface UnoEvent {
  seq: number;
  kind: string;
  playerId: string;
  otherPlayerId: string | null;
  effects: UnoEffect[];
}

export interface UnoPenalty {
  targetId: string;
  playedById: string;
  amount: number;
  source: UnoCardKind;
  challengeColour: UnoColour | null;
  challengeable: boolean;
  stackable: boolean;
  untilColour?: UnoColour | null;
}

export interface UnoDrawn {
  playerId: string;
  code: string;
}

export interface UnoCaughtWindow {
  offenderId: string;
}

export interface UnoTable {
  round: number;
  dealNumber: number;
  seats: string[];
  hands: Record<string, string[]>;
  drawPile: string[];
  discardPile: string[];
  side?: UnoSide;
  activeColour: UnoColour | null;
  direction: UnoDirection;
  turnSeat: number;
  colourChoice: string | null;
  penalty: UnoPenalty | null;
  drawn: UnoDrawn | null;
  unoCalled: string[];
  caughtWindow: UnoCaughtWindow | null;
  winnerId: string | null;
  moveCount: number;
  lastEvent: UnoEvent | null;
}

export interface UnoSeatView {
  playerId: string;
  cardCount: number;
  saidUno: boolean;
  eliminated?: boolean;
}

export interface UnoPenaltyView {
  targetId: string;
  amount: number;
  source: UnoCardKind;
  untilColour?: UnoColour | null;
}

export interface UnoOptionsView {
  canChooseColour: boolean;
  canPlay: boolean;
  canDraw: boolean;
  canPass: boolean;
  canChallenge: boolean;
  canCatch: boolean;
}

export interface UnoTableView {
  round: number;
  dealNumber: number;
  moveCount: number;
  side?: UnoSide;
  seats: UnoSeatView[];
  turnPlayerId: string | null;
  direction: UnoDirection;
  activeColour: UnoColour | null;
  openCard: string;
  drawPileCount: number;
  colourChoicePlayerId: string | null;
  penalty: UnoPenaltyView | null;
  caughtOffenderId: string | null;
  drawnCard: string | null;
  hand: string[];
  playable: string[];
  options: UnoOptionsView;
  winnerId: string | null;
  revealedHands: Record<string, string[]> | null;
  lastEvent: UnoEvent | null;
}

export interface UnoPlayContext {
  hand: readonly string[];
  openCard: UnoCard;
  activeColour: UnoColour | null;
}

export interface UnoDrawPenalty {
  amount: number;
  challengeable: boolean;
  stackable: boolean;
  drawsUntilColour?: boolean;
}

export interface UnoVariantRules {
  readonly key: LiveGameKey;
  readonly options: readonly LiveGameOptionKey[];
  readonly handSize: number;
  buildDeck(): string[];
  isLegalPlay(card: UnoCard, context: UnoPlayContext): boolean;
  penaltyFor(card: UnoCard): UnoDrawPenalty | null;
  isOut(hand: readonly string[]): boolean;
  canOpenWith?(card: UnoCard): boolean;
  scoreHand?(cards: readonly UnoCard[], side: UnoSide): number;
  demoScenario(playerIds: string[]): LiveDemoScenario | null;
}
