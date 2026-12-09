import { parseUnoCard, type UnoColour } from '../core/cards';
import { matchesOpenCard } from '../core/matching';
import { allClaimableCodes, faceCardOf, WILD_DRAW_FOUR_CODE } from './cards';

export function claimCodesFor(openFace: string, activeColour: UnoColour | null): string[] {
  const openCard = faceCardOf(openFace);
  if (!openCard) return [];
  return allClaimableCodes().filter((code) => {
    const card = parseUnoCard(code);
    return card !== null && matchesOpenCard(card, openCard, activeColour);
  });
}

export function isPlausibleClaim(
  claimCode: string,
  openFace: string,
  activeColour: UnoColour | null
): boolean {
  return claimCodesFor(openFace, activeColour).includes(claimCode);
}

export function claimNeedsColour(claimCode: string): boolean {
  return claimCode === WILD_DRAW_FOUR_CODE;
}
