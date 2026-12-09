import type {
  LiveCoachTrigger,
  LiveGameEngine,
  LiveRoundScores,
} from '../../engine';
import { handPoints } from './cards';
import { applyUnoAction } from './actions';
import { unoActionSchema } from './schema';
import { startUnoRound } from './start';
import { handOf } from './table';
import { viewForUnoPlayer } from './view';
import type { UnoAction, UnoTable, UnoTableView, UnoVariantRules } from './types';

export function coachTriggersOf(table: UnoTable): LiveCoachTrigger[] {
  const triggers: LiveCoachTrigger[] = [];
  const live = table.winnerId === null;
  if (live && table.moveCount === 0) triggers.push('start');
  if (live) triggers.push(`turn-of:${table.turnSeat}`);
  if (table.lastEvent) {
    triggers.push(`after-action:${table.lastEvent.kind}`);
    for (const effect of table.lastEvent.effects) triggers.push(`event:${effect}`);
  }
  return triggers;
}

export function roundScoresOf(table: UnoTable): LiveRoundScores | null {
  if (table.winnerId === null) return null;
  return {
    enteredBy: table.winnerId,
    entries: table.seats.map((playerId) => ({
      playerId,
      value: handPoints(handOf(table, playerId)),
    })),
  };
}

export function createUnoEngine(
  rules: UnoVariantRules
): LiveGameEngine<UnoTable, UnoAction, UnoTableView> {
  return {
    key: rules.key,
    options: rules.options,
    actionSchema: unoActionSchema,
    startRound: (input) => startUnoRound(rules, input),
    applyAction: (table, playerId, action, randomBelow) =>
      applyUnoAction(rules, table, playerId, action, randomBelow),
    viewForPlayer: (table, viewerId) => viewForUnoPlayer(rules, table, viewerId),
    isRoundOver: (table) => table.winnerId !== null,
    roundScores: roundScoresOf,
    activeCoachTriggers: coachTriggersOf,
    demoScenario: (playerIds) => rules.demoScenario(playerIds),
  };
}
