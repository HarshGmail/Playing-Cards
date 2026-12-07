import { showdownHandTotal, type ShowdownCardCode, type ShowdownRank } from './showdownCards';

const DECK_SEPARATOR = '.';
const COMPACT_CARD_LENGTH = 2;

export function toCompactCard(code: ShowdownCardCode): string {
  return code.split(DECK_SEPARATOR)[0];
}

export function compactCards(codes: ShowdownCardCode[]): string {
  return codes.map(toCompactCard).join('');
}

export function expandCompactCards(compact: string): string[] {
  const cards: string[] = [];
  for (let start = 0; start < compact.length; start += COMPACT_CARD_LENGTH) {
    cards.push(compact.slice(start, start + COMPACT_CARD_LENGTH));
  }
  return cards;
}

export function compactCardTotal(compact: string, jokerRank: ShowdownRank): number {
  return showdownHandTotal(expandCompactCards(compact), jokerRank);
}
