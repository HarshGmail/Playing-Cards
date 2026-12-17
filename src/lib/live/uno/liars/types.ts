import type { LiveSpectatorView } from '../../engine';
import type { UnoColour } from '../core/cards';
import type { UnoDirection, UnoOptionsView, UnoTable, UnoTableView } from '../core/types';

export type LiarsVerdict = 'truth' | 'lie' | 'regular';

export type LiarsHandEffect = { type: 'pass-hands' } | { type: 'swap'; withPlayerId: string };

export interface LiarsClaim {
  playedById: string;
  actualCode: string;
  claimedCode: string;
  goingOut: boolean;
  handEffect: LiarsHandEffect | null;
  previousOpenFace: string;
  previousOpenHidden: boolean;
  previousActiveColour: UnoColour | null;
  previousDirection: UnoDirection;
}

export interface LiarsReveal {
  playerId: string;
  code: string;
  verdict: LiarsVerdict;
}

export interface LiarsWildChallenge {
  chooserId: string;
  colour: UnoColour;
  responses: Record<string, string>;
  reveals: LiarsReveal[];
}

export interface LiarsTable extends UnoTable {
  openFace: string;
  openHidden: boolean;
  claim: LiarsClaim | null;
  wildChallenge: LiarsWildChallenge | null;
  winnerIds: string[];
  reveal: LiarsReveal | null;
}

export type LiarsAction =
  | {
      type: 'play';
      card: string;
      colour?: UnoColour;
      uno?: boolean;
      faceDown?: boolean;
      claim?: string;
      swapWith?: string;
    }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'challenge' }
  | { type: 'catch' }
  | { type: 'accept' }
  | { type: 'answer-wild-challenge'; card: string }
  | { type: 'reveal-wild-challenge'; target: string };

export type LiarsActionType = LiarsAction['type'];

export interface LiarsClaimView {
  playedById: string;
  claimedCode: string;
  goingOut: boolean;
}

export interface LiarsWildChallengeView {
  chooserId: string;
  colour: UnoColour;
  answeredIds: string[];
  awaitingIds: string[];
  reveals: LiarsReveal[];
}

export interface LiarsOptionsView extends UnoOptionsView {
  canAccept: boolean;
  canAnswer: boolean;
  canReveal: boolean;
}

export interface LiarsTableView extends Omit<UnoTableView, 'options'> {
  openHidden: boolean;
  openLiar: boolean;
  winnerIds: string[];
  options: LiarsOptionsView;
  claim: LiarsClaimView | null;
  reveal: LiarsReveal | null;
  wildChallenge: LiarsWildChallengeView | null;
}

export interface LiarsFaceDownView {
  claimedCode: string;
  actualCode: string;
}

export type LiarsSpectatorView = LiveSpectatorView<LiarsTableView> & {
  openFaceDown: LiarsFaceDownView | null;
};
