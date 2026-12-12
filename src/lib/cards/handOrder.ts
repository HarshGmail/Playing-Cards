import type { ShowdownCardCode } from './showdownCards';

export function mergeHandOrder(
  savedOrder: ShowdownCardCode[],
  hand: ShowdownCardCode[]
): ShowdownCardCode[] {
  const inHand = new Set(hand);
  const kept = savedOrder.filter((card) => inHand.has(card));
  const keptSet = new Set(kept);
  return [...kept, ...hand.filter((card) => !keptSet.has(card))];
}

export function mergeHandOrderWithCopies(savedOrder: string[], hand: string[]): string[] {
  const copiesLeft = new Map<string, number>();
  for (const card of hand) copiesLeft.set(card, (copiesLeft.get(card) ?? 0) + 1);

  const takeCopy = (card: string): boolean => {
    const copies = copiesLeft.get(card) ?? 0;
    if (copies === 0) return false;
    copiesLeft.set(card, copies - 1);
    return true;
  };

  const kept = savedOrder.filter(takeCopy);
  const appended = hand.filter(takeCopy);
  return [...kept, ...appended];
}

export function addedHandCards(
  before: ShowdownCardCode[],
  after: ShowdownCardCode[]
): ShowdownCardCode[] {
  const unmatched = [...before];
  return after.filter((card) => {
    const index = unmatched.indexOf(card);
    if (index === -1) return true;
    unmatched.splice(index, 1);
    return false;
  });
}
