import type { LiveCoachTrigger } from '../engine';
import { canShowNow } from './rules';
import type { LeastCountTable } from './table';

export const OPEN_PICK_TRIGGER = 'event:open-pick';
export const DECK_DRAW_TRIGGER = 'event:deck-draw';
export const TIPLU_SEEN_TRIGGER = 'event:tiplu-seen';
export const RESHUFFLE_TRIGGER = 'event:reshuffle';
export const CAN_SHOW_TRIGGER = 'event:can-show';

function triggersAfterLastEvent(table: LeastCountTable): LiveCoachTrigger[] {
  const event = table.lastEvent;
  if (!event) return [];
  const triggers: LiveCoachTrigger[] = [`after-action:${event.kind}`];
  if (event.drawnFrom === 'open') triggers.push(OPEN_PICK_TRIGGER);
  if (event.drawnFrom === 'closed') triggers.push(DECK_DRAW_TRIGGER);
  if (event.revealedTiplu) triggers.push(TIPLU_SEEN_TRIGGER);
  if (event.reshuffled) triggers.push(RESHUFFLE_TRIGGER);
  return triggers;
}

export function leastCountCoachTriggers(table: LeastCountTable): LiveCoachTrigger[] {
  if (table.reveal) return triggersAfterLastEvent(table);
  const triggers: LiveCoachTrigger[] = [];
  if (table.moveCount === 0) triggers.push('start');
  triggers.push(`turn-of:${table.turnSeat}`, ...triggersAfterLastEvent(table));
  if (canShowNow(table)) triggers.push(CAN_SHOW_TRIGGER);
  return triggers;
}
