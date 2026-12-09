import { parseUnoCard, type UnoCard, type UnoColour } from '@/lib/live/uno/core/cards';
import type { UnoEvent } from '@/lib/live/uno/core/types';

export type UnoToastTone = 'info' | 'skip' | 'draw' | 'uno' | 'caught';

export interface UnoToastCopy {
  message: string;
  tone: UnoToastTone;
}

export const COLOUR_NAME: Record<UnoColour, string> = {
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
  pink: 'Pink',
  teal: 'Teal',
  orange: 'Orange',
  purple: 'Purple',
};

const KIND_NAME: Record<UnoCard['kind'], string> = {
  number: '',
  'draw-one': 'Draw One',
  'draw-two': 'Draw Two',
  'draw-five': 'Draw Five',
  reverse: 'Reverse',
  skip: 'Skip',
  'skip-everyone': 'Skip Everyone',
  flip: 'Flip',
  wild: 'Wild',
  'wild-draw-two': 'Wild Draw Two',
  'wild-draw-four': 'Wild Draw Four',
  'wild-draw-color': 'Wild Draw Color',
};

export function unoCardLabel(code: string): string {
  const card = parseUnoCard(code);
  if (!card) return 'Unknown card';
  if (card.colour === null) return KIND_NAME[card.kind];
  const detail = card.kind === 'number' ? String(card.value) : KIND_NAME[card.kind];
  return `${COLOUR_NAME[card.colour]} ${detail}`;
}

export function describeUnoEvent(
  event: UnoEvent,
  nameOf: (playerId: string) => string
): UnoToastCopy | null {
  const actor = nameOf(event.playerId);
  const other = event.otherPlayerId ? nameOf(event.otherPlayerId) : 'The next player';
  const effects = new Set(event.effects);
  if (effects.has('went-out')) return { message: `${actor} is out!`, tone: 'info' };
  if (effects.has('caught')) {
    return { message: `${actor} caught ${other}: 2 cards`, tone: 'caught' };
  }
  if (effects.has('uno-missed')) {
    return { message: `${actor} has one card. Press Caught!`, tone: 'caught' };
  }
  if (effects.has('uno')) return { message: `${actor} called UNO!`, tone: 'uno' };
  if (effects.has('flip')) return { message: `${actor} flipped the table over`, tone: 'info' };
  if (effects.has('challenge-guilty')) {
    return { message: `Challenge won: ${other} takes the penalty`, tone: 'draw' };
  }
  if (effects.has('challenge-innocent')) {
    return { message: `Challenge lost: ${actor} takes the penalty and 2 more`, tone: 'draw' };
  }
  if (effects.has('wild-draw-four')) return { message: `${other} draws 4`, tone: 'draw' };
  if (effects.has('wild-draw-two')) return { message: `${other} draws 2`, tone: 'draw' };
  if (effects.has('wild-draw-color')) {
    return { message: `${other} draws until the colour comes up`, tone: 'draw' };
  }
  if (effects.has('draw-five')) return { message: `${other} draws 5`, tone: 'draw' };
  if (effects.has('draw-two')) return { message: `${other} draws 2`, tone: 'draw' };
  if (effects.has('draw-one')) return { message: `${other} draws 1`, tone: 'draw' };
  if (effects.has('skip-everyone')) return { message: 'Everyone else is skipped', tone: 'skip' };
  if (effects.has('skip')) return { message: `${other} is skipped`, tone: 'skip' };
  if (effects.has('reverse')) return { message: 'Direction reversed', tone: 'skip' };
  if (effects.has('drew-penalty')) return { message: `${actor} draws the penalty`, tone: 'draw' };
  return null;
}
