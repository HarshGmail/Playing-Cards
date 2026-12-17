import type { LiveGameEngine, LiveRoundScores } from '../../engine';
import { cardPoints } from '../core/cards';
import { coachTriggersOf } from '../core/engine';
import { handOf } from '../core/table';
import { applyLiarsAction } from './actions';
import { faceCardOf } from './cards';
import { liarsDemoScenario } from './demoScenario';
import { LIARS_LIVE_OPTIONS } from './options';
import { liarsActionSchema } from './schema';
import { startLiarsRound } from './start';
import { isLiarsRoundOver } from './state';
import type { LiarsAction, LiarsTable, LiarsTableView } from './types';
import { viewForLiarsPlayer, viewForLiarsSpectator } from './view';

export function liarsHandPoints(codes: readonly string[]): number {
  return codes.reduce((total, code) => {
    const card = faceCardOf(code);
    return card ? total + cardPoints(card) : total;
  }, 0);
}

export function liarsRoundScores(table: LiarsTable): LiveRoundScores | null {
  if (!isLiarsRoundOver(table)) return null;
  return {
    enteredBy: table.winnerIds[0],
    entries: table.seats.map((playerId) => ({
      playerId,
      value: table.winnerIds.includes(playerId) ? 0 : liarsHandPoints(handOf(table, playerId)),
    })),
  };
}

export const liarsEngine: LiveGameEngine<LiarsTable, LiarsAction, LiarsTableView> = {
  key: 'liar-s-uno',
  options: LIARS_LIVE_OPTIONS,
  actionSchema: liarsActionSchema,
  startRound: startLiarsRound,
  applyAction: applyLiarsAction,
  viewForPlayer: viewForLiarsPlayer,
  viewForSpectator: viewForLiarsSpectator,
  isRoundOver: isLiarsRoundOver,
  roundScores: liarsRoundScores,
  activeCoachTriggers: coachTriggersOf,
  demoScenario: liarsDemoScenario,
};
