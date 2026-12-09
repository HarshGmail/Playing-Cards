import type { Rank } from '@/lib/cards/card';
import type { ShowdownCardCode } from '@/lib/cards/showdownCards';

export type TurnStage = 'draw' | 'discard';

export type DrawSource = 'open' | 'closed';

export type LeastCountMoveKind = 'draw' | 'lay' | 'discard' | 'show';

export type ScoringMethod = 'declared' | 'laid-run' | 'no-run';

export interface LeastCountEvent {
  seq: number;
  kind: LeastCountMoveKind;
  playerId: string;
  drawnFrom: DrawSource | null;
  pickedOpenCard: ShowdownCardCode | null;
  laidRun: ShowdownCardCode[] | null;
  discarded: ShowdownCardCode | null;
  revealedTiplu: boolean;
  reshuffled: boolean;
}

export interface LeastCountScoreLine {
  playerId: string;
  score: number;
  scoring: ScoringMethod;
  hand: ShowdownCardCode[];
  laidRun: ShowdownCardCode[] | null;
  groups: ShowdownCardCode[][];
  loose: ShowdownCardCode[];
}

export interface LeastCountReveal {
  showerId: string;
  tipluCard: ShowdownCardCode;
  wildRank: Rank;
  lines: LeastCountScoreLine[];
}

export interface LeastCountTable {
  round: number;
  dealNumber: number;
  seats: string[];
  firstSeat: number;
  turnSeat: number;
  stage: TurnStage;
  hands: Record<string, ShowdownCardCode[]>;
  laidRuns: Record<string, ShowdownCardCode[]>;
  closedDeck: ShowdownCardCode[];
  openPile: ShowdownCardCode[];
  tiplu: ShowdownCardCode;
  tipluRank: Rank;
  tipluSeenBy: string[];
  moveCount: number;
  reshuffles: number;
  lastEvent: LeastCountEvent | null;
  reveal: LeastCountReveal | null;
}

export interface LeastCountSeatView {
  playerId: string;
  cardCount: number;
  laidRun: ShowdownCardCode[] | null;
}

export interface LeastCountTableView {
  round: number;
  dealNumber: number;
  seats: LeastCountSeatView[];
  firstPlayerId: string;
  turnPlayerId: string | null;
  stage: TurnStage;
  openCard: ShowdownCardCode | null;
  openPileCount: number;
  closedCount: number;
  tipluCard: ShowdownCardCode | null;
  wildRank: Rank | null;
  myHand: ShowdownCardCode[] | null;
  canPickOpen: boolean;
  canDrawClosed: boolean;
  canLayRun: boolean;
  canDiscard: boolean;
  canShow: boolean;
  lastEvent: LeastCountEvent | null;
  reveal: LeastCountReveal | null;
}
