import type { LiveGameEngine } from '../engine';
import { leastCountCoachTriggers } from './coach';
import { leastCountDemoScenario } from './demoScenario';
import { startLeastCountRound } from './deal';
import { applyLeastCountMove, leastCountMoveSchema, type LeastCountMove } from './moves';
import { LEAST_COUNT_LIVE_OPTIONS } from './options';
import { viewLeastCountSpectator, viewLeastCountTable } from './view';
import type { LeastCountTable, LeastCountTableView } from './table';

export const leastCountEngine: LiveGameEngine<
  LeastCountTable,
  LeastCountMove,
  LeastCountTableView
> = {
  key: 'least-count',
  options: LEAST_COUNT_LIVE_OPTIONS,
  actionSchema: leastCountMoveSchema,
  startRound: startLeastCountRound,
  applyAction: applyLeastCountMove,
  viewForPlayer: viewLeastCountTable,
  viewForSpectator: viewLeastCountSpectator,
  isRoundOver: (table) => table.reveal !== null,
  roundScores(table) {
    if (!table.reveal) return null;
    return {
      enteredBy: table.reveal.showerId,
      entries: table.reveal.lines.map((line) => ({ playerId: line.playerId, value: line.score })),
    };
  },
  activeCoachTriggers: leastCountCoachTriggers,
  demoScenario: leastCountDemoScenario,
};
