import type { ShowdownCardCode } from '@/lib/cards/showdownCards';
import {
  classifyDiscard,
  discardMatchesOpenCard,
  type Discard,
  type PickSource,
  type ShowdownTable,
} from '@/lib/domain/onlineShowdown';
import { MAX_CARDS_PUT_DOWN } from '@/lib/schemas/onlineShowdown';
import { combinationsOf, uniqueCandidates } from '../candidates';
import type { LeastShowdownAction } from './engine';

const PICK_WHEN_UNMATCHED: ReadonlyArray<PickSource | null> = ['open', 'closed'];
const PICK_WHEN_MATCHED: ReadonlyArray<PickSource | null> = [null, 'open', 'closed'];
const SMALLEST_DISCARD = 1;

function discardsOf(hand: readonly ShowdownCardCode[]): Discard[] {
  const discards: Discard[] = [];
  for (let size = SMALLEST_DISCARD; size <= MAX_CARDS_PUT_DOWN; size += 1) {
    for (const cards of combinationsOf(hand, size)) {
      const discard = classifyDiscard(cards);
      if (discard) discards.push(discard);
    }
  }
  return discards;
}

function picksFor(
  discard: Discard,
  openCard: ShowdownCardCode | null
): ReadonlyArray<PickSource | null> {
  return discardMatchesOpenCard(discard, openCard) ? PICK_WHEN_MATCHED : PICK_WHEN_UNMATCHED;
}

export function leastShowdownCandidates(
  table: ShowdownTable,
  viewerId: string
): LeastShowdownAction[] {
  const hand = table.hands[viewerId] ?? [];
  const openCard = table.openPile.at(-1) ?? null;
  const putDowns = discardsOf(hand).flatMap((discard) =>
    picksFor(discard, openCard).map((pick): LeastShowdownAction => ({
      type: 'put-down',
      discard: discard.cards,
      pick,
    }))
  );
  return uniqueCandidates<LeastShowdownAction>([{ type: 'show' }, ...putDowns]);
}
