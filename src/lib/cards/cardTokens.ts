import { PRINTED_JOKER_RANK, type ShowdownCardCode } from './showdownCards';

const CARD_NOTATION = /^(10|[2-9]|[AJQK])([♠♥♣♦])$/;
const JOKER_NOTATION = 'Joker';
const DOC_SUIT_TO_CODE: Record<string, string> = { '♠': 'S', '♥': 'H', '♣': 'C', '♦': 'D' };
const DOC_RANK_TO_CODE: Record<string, string> = { '10': 'T' };
const DECK_SUFFIX = '.0';

export interface CardToken {
  text: string;
  code: ShowdownCardCode | null;
}

export interface CardsBlock {
  tokens: CardToken[];
  caption: string | null;
}

export function parseCardToken(token: string): ShowdownCardCode | null {
  if (token === JOKER_NOTATION) return `${PRINTED_JOKER_RANK}1${DECK_SUFFIX}`;
  const match = CARD_NOTATION.exec(token);
  if (!match) return null;
  const [, docRank, docSuit] = match;
  const rank = DOC_RANK_TO_CODE[docRank] ?? docRank;
  return `${rank}${DOC_SUIT_TO_CODE[docSuit]}${DECK_SUFFIX}`;
}

export interface CardBlockLines {
  words: string[];
  caption: string | null;
}

export function splitCardBlock(source: string): CardBlockLines {
  const [cardLine = '', ...captionLines] = source.trim().split('\n');
  const words = cardLine.split(/\s+/).filter((text) => text.length > 0);
  const caption = captionLines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join(' ');
  return { words, caption: caption.length > 0 ? caption : null };
}

export function parseCardsBlock(source: string): CardsBlock {
  const { words, caption } = splitCardBlock(source);
  return { tokens: words.map((text) => ({ text, code: parseCardToken(text) })), caption };
}
