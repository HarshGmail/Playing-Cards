import { RANK_LABEL, RANKS, SUIT_SYMBOL, SUITS, isRedSuit, type Rank, type Suit } from './card';

export type ShowdownCardCode = string;

export const PRINTED_JOKER_RANK = 'X';

export type ShowdownRank = Rank | typeof PRINTED_JOKER_RANK;

export interface ShowdownCard {
  code: ShowdownCardCode;
  rank: ShowdownRank;
  suit: Suit | null;
  deck: number;
}

export const HAND_SIZE = 7;
export const PRINTED_JOKERS_PER_DECK = 2;
export const CARDS_PER_DECK = SUITS.length * RANKS.length + PRINTED_JOKERS_PER_DECK;
export const DEFAULT_DECK_COUNT = 1;
export const MAX_DECK_COUNT = 4;

const DECK_SEPARATOR = '.';
const PRINTED_JOKER_LABEL = 'JOKER';
const SEVEN_OF_HEARTS_FACE = '7H';
const SKIP_RANK: Rank = 'J';

export const SHOWDOWN_RANK_POINTS: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 10,
  Q: 10,
  K: 10,
};

function faceOf(code: ShowdownCardCode): string {
  return code.split(DECK_SEPARATOR)[0];
}

export function parseShowdownCard(code: ShowdownCardCode): ShowdownCard {
  const [face, deckText] = code.split(DECK_SEPARATOR);
  const deck = Number(deckText);
  if (face.startsWith(PRINTED_JOKER_RANK)) {
    return { code, rank: PRINTED_JOKER_RANK, suit: null, deck };
  }
  return { code, rank: face.slice(0, -1) as Rank, suit: face.slice(-1) as Suit, deck };
}

export function isPrintedJoker(code: ShowdownCardCode): boolean {
  return faceOf(code).startsWith(PRINTED_JOKER_RANK);
}

export function rankOf(code: ShowdownCardCode): ShowdownRank {
  return parseShowdownCard(code).rank;
}

export function isSevenOfHearts(code: ShowdownCardCode): boolean {
  return faceOf(code) === SEVEN_OF_HEARTS_FACE;
}

export function isSkipCard(code: ShowdownCardCode): boolean {
  return rankOf(code) === SKIP_RANK;
}

export function sameFace(a: ShowdownCardCode, b: ShowdownCardCode): boolean {
  return faceOf(a) === faceOf(b);
}

export function buildShoe(decks: number): ShowdownCardCode[] {
  const shoe: ShowdownCardCode[] = [];
  for (let deck = 0; deck < decks; deck += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) shoe.push(`${rank}${suit}${DECK_SEPARATOR}${deck}`);
    }
    for (let joker = 1; joker <= PRINTED_JOKERS_PER_DECK; joker += 1) {
      shoe.push(`${PRINTED_JOKER_RANK}${joker}${DECK_SEPARATOR}${deck}`);
    }
  }
  return shoe;
}

export function isJoker(code: ShowdownCardCode, jokerRank: ShowdownRank | null): boolean {
  const rank = rankOf(code);
  return rank === PRINTED_JOKER_RANK || rank === jokerRank;
}

export function showdownCardPoints(code: ShowdownCardCode, jokerRank: ShowdownRank | null): number {
  if (isJoker(code, jokerRank)) return 0;
  return SHOWDOWN_RANK_POINTS[rankOf(code) as Rank];
}

export function showdownHandTotal(
  codes: ShowdownCardCode[],
  jokerRank: ShowdownRank | null
): number {
  return codes.reduce((sum, code) => sum + showdownCardPoints(code, jokerRank), 0);
}

export function showdownCardLabel(code: ShowdownCardCode): string {
  const card = parseShowdownCard(code);
  if (card.suit === null) return PRINTED_JOKER_LABEL;
  return `${RANK_LABEL[card.rank as Rank]}${SUIT_SYMBOL[card.suit]}`;
}

export function showdownRankLabel(rank: ShowdownRank): string {
  return rank === PRINTED_JOKER_RANK ? PRINTED_JOKER_LABEL : RANK_LABEL[rank];
}

export function isRedCard(code: ShowdownCardCode): boolean {
  const { suit } = parseShowdownCard(code);
  return suit !== null && isRedSuit(suit);
}

function sortKey(code: ShowdownCardCode): number {
  const card = parseShowdownCard(code);
  if (card.suit === null) return SUITS.length * RANKS.length;
  return SUITS.indexOf(card.suit) * RANKS.length + RANKS.indexOf(card.rank as Rank);
}

export function sortShowdownHand(codes: ShowdownCardCode[]): ShowdownCardCode[] {
  return [...codes].sort((a, b) => sortKey(a) - sortKey(b) || a.localeCompare(b));
}
