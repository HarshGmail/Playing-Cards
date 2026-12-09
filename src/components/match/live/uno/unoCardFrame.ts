import type { UnoSide } from '@/lib/live/uno/core/faces';

export type UnoCardFrame = 'black' | 'white';

export function frameForSide(side: UnoSide): UnoCardFrame {
  return side === 'light' ? 'white' : 'black';
}
