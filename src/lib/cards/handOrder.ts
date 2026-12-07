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
