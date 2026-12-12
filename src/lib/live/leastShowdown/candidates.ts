import type { ShowdownCardCode } from '@/lib/cards/showdownCards';
import { classifyDiscard, type ShowdownTable } from '@/lib/domain/onlineShowdown';
import { MAX_CARDS_PUT_DOWN } from '@/lib/schemas/onlineShowdown';
import { combinationsOf, uniqueCandidates } from '../candidates';
import type { LeastShowdownAction } from './engine';

const PICK_CHOICES = [null, 'open', 'closed'] as const;
const SMALLEST_DISCARD = 1;

function discardGroupsOf(hand: readonly ShowdownCardCode[]): ShowdownCardCode[][] {
  const groups: ShowdownCardCode[][] = [];
  for (let size = SMALLEST_DISCARD; size <= MAX_CARDS_PUT_DOWN; size += 1) {
    for (const cards of combinationsOf(hand, size)) {
      const discard = classifyDiscard(cards);
      if (discard) groups.push(discard.cards);
    }
  }
  return groups;
}

export function leastShowdownCandidates(table: ShowdownTable, viewerId: string): LeastShowdownAction[] {
  const hand = table.hands[viewerId] ?? [];
  const putDowns = discardGroupsOf(hand).flatMap((discard) =>
    PICK_CHOICES.map((pick): LeastShowdownAction => ({ type: 'put-down', discard, pick }))
  );
  return uniqueCandidates<LeastShowdownAction>([{ type: 'show' }, ...putDowns]);
}
