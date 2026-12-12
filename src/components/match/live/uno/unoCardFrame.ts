import type { UnoColour } from '@/lib/live/uno/core/cards';
import type { UnoSide } from '@/lib/live/uno/core/faces';

export type UnoCardFrame = 'black' | 'white';

const BLACK_FRAME_SHADOW_CLASS = 'shadow-md';
const WHITE_FRAME_SHADOW_CLASS = 'shadow-lg';
const NEUTRAL_TINT_SHADOW_CLASS = 'shadow-stone-700/40';

const TINT_SHADOW_CLASSES: Record<UnoColour, string> = {
  red: 'shadow-red-700/40',
  yellow: 'shadow-amber-600/40',
  green: 'shadow-green-700/40',
  blue: 'shadow-blue-700/40',
  pink: 'shadow-pink-700/40',
  teal: 'shadow-teal-700/40',
  orange: 'shadow-orange-700/40',
  purple: 'shadow-purple-700/40',
};

export function frameForSide(side: UnoSide): UnoCardFrame {
  return side === 'light' ? 'white' : 'black';
}

export function frameShadowClass(frame: UnoCardFrame, colour: UnoColour | null): string {
  if (frame === 'black') return BLACK_FRAME_SHADOW_CLASS;
  const tint = colour ? TINT_SHADOW_CLASSES[colour] : NEUTRAL_TINT_SHADOW_CLASS;
  return `${WHITE_FRAME_SHADOW_CLASS} ${tint}`;
}
