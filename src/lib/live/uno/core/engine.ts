import type {
  LiveCoachTrigger,
  LiveGameEngine,
  LiveRoundScores,
} from '../../engine';
import { applyUnoAction } from './actions';
import { activeCardsOf, sideOf } from './table';
import { unoActionSchema } from './schema';
import { startUnoRound } from './start';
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

export function roundScoresFor(rules: UnoVariantRules, table: UnoTable): LiveRoundScores | null {
  if (table.winnerId === null) return null;
  const side = sideOf(table);
  return {
    enteredBy: table.winnerId,
    entries: table.seats.map((playerId) => ({
      playerId,
      value: rules.scoreHand(activeCardsOf(table, playerId), side),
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
    roundScores: (table) => roundScoresFor(rules, table),
    activeCoachTriggers: coachTriggersOf,
    demoScenario: (playerIds) => rules.demoScenario(playerIds),
  };
}
