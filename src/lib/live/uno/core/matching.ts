import { isActionKind, isWildKind, type UnoCard, type UnoColour } from './cards';

export type UnoMatch = 'colour' | 'number' | 'symbol';

export function matchOf(
  card: UnoCard,
  openCard: UnoCard,
  activeColour: UnoColour | null
): UnoMatch | null {
  if (activeColour !== null && card.colour === activeColour) return 'colour';
  if (card.kind === 'number' && openCard.kind === 'number' && card.value === openCard.value) {
    return 'number';
  }
  if (isActionKind(card.kind) && card.kind === openCard.kind) return 'symbol';
  return null;
}

export function matchesOpenCard(
  card: UnoCard,
  openCard: UnoCard,
  activeColour: UnoColour | null
): boolean {
  return isWildKind(card.kind) || matchOf(card, openCard, activeColour) !== null;
}
