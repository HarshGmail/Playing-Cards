import type { LiveGameEngine } from '../../engine';
import { coachTriggersOf } from '../core/engine';
import type { UnoAction, UnoTableView } from '../core/types';
import { applyNoMercyAction } from './actions';
import { UNO_NO_MERCY_LIVE_OPTIONS } from './options';
import { noMercyDemoScenario } from './demoScenario';
import { noMercyRoundScores } from './scoring';
import { noMercyActionSchema } from './schema';
import { startNoMercyRound } from './start';
import type { NoMercyTable } from './types';
import { viewForNoMercyPlayer, viewForNoMercySpectator } from './view';

export const unoNoMercyEngine: LiveGameEngine<NoMercyTable, UnoAction, UnoTableView> = {
  key: 'uno-no-mercy',
  options: UNO_NO_MERCY_LIVE_OPTIONS,
  actionSchema: noMercyActionSchema,
  startRound: startNoMercyRound,
  applyAction: applyNoMercyAction,
  viewForPlayer: viewForNoMercyPlayer,
  viewForSpectator: viewForNoMercySpectator,
  isRoundOver: (table) => table.winnerId !== null,
  roundScores: noMercyRoundScores,
  activeCoachTriggers: coachTriggersOf,
  demoScenario: noMercyDemoScenario,
};
