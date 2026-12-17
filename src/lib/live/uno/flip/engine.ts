import type { LiveGameEngine } from '../../engine';
import { createUnoEngine } from '../core/engine';
import type { UnoAction, UnoTable } from '../core/types';
import { unoFlipRules } from './rules';
import { viewForFlipPlayer, viewForFlipSpectator, type UnoFlipTableView } from './view';

export const unoFlipEngine: LiveGameEngine<UnoTable, UnoAction, UnoFlipTableView> = {
  ...createUnoEngine(unoFlipRules),
  viewForPlayer: (table, viewerId) => viewForFlipPlayer(table, viewerId),
  viewForSpectator: viewForFlipSpectator,
};
