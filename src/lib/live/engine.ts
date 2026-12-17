import type { ZodType, ZodTypeDef } from 'zod';
import type { RandomBelow } from '@/lib/cards/shuffle';
import type { LiveGameKey } from './gameKeys';

export type LiveGameOptionKey = 'deckCount';

export class IllegalLiveActionError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'IllegalLiveActionError';
  }
}

export interface LiveRoundStart {
  round: number;
  dealNumber: number;
  decks: number;
  seats: string[];
  randomBelow: RandomBelow;
  deckOrder?: readonly string[];
}

export interface LiveRoundScore {
  playerId: string;
  value: number;
  wrongShow?: boolean;
}

export interface LiveRoundScores {
  enteredBy: string;
  entries: LiveRoundScore[];
}

export type LiveCoachTrigger =
  | 'start'
  | `turn-of:${number}`
  | `after-action:${string}`
  | `event:${string}`;

export interface LiveCoachStep {
  id: string;
  trigger: LiveCoachTrigger;
  title: string;
  body: string;
  forPlayer?: string;
}

export interface LiveDemoScenario {
  decks: number;
  deckOrder: readonly string[];
  coachSteps: LiveCoachStep[];
}

export interface LiveGameEngine<TTable, TAction, TView> {
  readonly key: LiveGameKey;
  readonly options: readonly LiveGameOptionKey[];
  readonly actionSchema: ZodType<TAction, ZodTypeDef, unknown>;
  startRound(input: LiveRoundStart): TTable;
  applyAction(table: TTable, playerId: string, action: TAction, randomBelow: RandomBelow): TTable;
  viewForPlayer(table: TTable, viewerId: string | null): TView;
  viewForSpectator?(table: TTable): LiveSpectatorView<TView>;
  isRoundOver(table: TTable): boolean;
  roundScores(table: TTable): LiveRoundScores | null;
  activeCoachTriggers?(table: TTable): LiveCoachTrigger[];
  demoScenario?(playerIds: string[]): LiveDemoScenario | null;
  candidateActions?(table: TTable, viewerId: string): TAction[];
}

export type LiveSpectatorHands = Record<string, string[]>;

export type LiveSpectatorView<TView> = TView & {
  allHands: LiveSpectatorHands;
  upcomingCards: string[];
};

export type AnyLiveGameEngine = LiveGameEngine<unknown, unknown, unknown>;

export type LivePhase = 'idle' | 'playing' | 'revealed';

export interface LiveCoachCardView {
  id: string;
  title: string;
  body: string;
  stepNumber: number;
  totalSteps: number;
}

export interface LiveDemoView {
  offered: boolean;
  round: boolean;
  coach: LiveCoachCardView | null;
}

export interface LiveGameView<TView> {
  version: number;
  phase: LivePhase;
  roundRecorded: boolean;
  spectatorsSeeHands: boolean;
  table: TView | null;
  demo: LiveDemoView;
}
