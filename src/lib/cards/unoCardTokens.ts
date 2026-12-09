import { parseUnoCard } from '../live/uno/core/cards';
import { isLiarsCardCode, isWildLiarsChallenge, plainCodeOf } from '../live/uno/liars/cards';
import { splitCardBlock } from './cardTokens';

const BACK_TOKEN = 'back';
const FLIP_SEPARATOR = '/';
const FLIP_FACE_COUNT = 2;
const WILD_LIARS_CHALLENGE_FACE_CODE = 'W';
const WILD_LIARS_CHALLENGE_CENTRE = '?';
const WILD_LIARS_CHALLENGE_LABEL = "Wild Liar's Challenge";

export interface UnoFaceToken {
  code: string;
  liar: boolean;
  centre: string | null;
  label: string | null;
}

export type UnoCardToken =
  | { text: string; kind: 'back' }
  | ({ text: string; kind: 'face' } & UnoFaceToken)
  | { text: string; kind: 'flip'; light: string; dark: string }
  | { text: string; kind: 'unknown' };

export interface UnoCardsBlock {
  tokens: UnoCardToken[];
  caption: string | null;
}

function parseFace(text: string): UnoFaceToken | null {
  if (isWildLiarsChallenge(text)) {
    return {
      code: WILD_LIARS_CHALLENGE_FACE_CODE,
      liar: true,
      centre: WILD_LIARS_CHALLENGE_CENTRE,
      label: WILD_LIARS_CHALLENGE_LABEL,
    };
  }
  const liar = isLiarsCardCode(text);
  const code = liar ? plainCodeOf(text) : text;
  if (parseUnoCard(code) === null) return null;
  return { code, liar, centre: null, label: null };
}

function parseFlip(text: string): UnoCardToken {
  const faces = text.split(FLIP_SEPARATOR);
  const [light = '', dark = ''] = faces;
  const isFlipCard =
    faces.length === FLIP_FACE_COUNT && parseUnoCard(light) !== null && parseUnoCard(dark) !== null;
  return isFlipCard ? { text, kind: 'flip', light, dark } : { text, kind: 'unknown' };
}

export function parseUnoCardToken(text: string): UnoCardToken {
  if (text === BACK_TOKEN) return { text, kind: 'back' };
  if (text.includes(FLIP_SEPARATOR)) return parseFlip(text);
  const face = parseFace(text);
  return face ? { text, kind: 'face', ...face } : { text, kind: 'unknown' };
}

export function parseUnoCardsBlock(source: string): UnoCardsBlock {
  const { words, caption } = splitCardBlock(source);
  return { tokens: words.map(parseUnoCardToken), caption };
}
