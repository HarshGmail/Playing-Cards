import type { RandomBelow } from '@/lib/cards/shuffle';
import { MAX_CANDIDATE_ACTIONS } from './candidates';
import type { LiveGameEngine } from './engine';

const DRY_RUN_RANDOM: RandomBelow = () => 0;

function acceptsAction<TTable, TAction, TView>(
  engine: LiveGameEngine<TTable, TAction, TView>,
  table: TTable,
  viewerId: string,
  action: TAction
): boolean {
  try {
    engine.applyAction(structuredClone(table), viewerId, action, DRY_RUN_RANDOM);
    return true;
  } catch {
    return false;
  }
}

export function legalActionsFor<TTable, TAction, TView>(
  engine: LiveGameEngine<TTable, TAction, TView>,
  table: TTable,
  viewerId: string
): TAction[] {
  if (!engine.candidateActions) return [];
  return engine
    .candidateActions(table, viewerId)
    .slice(0, MAX_CANDIDATE_ACTIONS)
    .filter((action) => acceptsAction(engine, table, viewerId, action));
}
