'use client';

import type { UnoSideBadgeProps } from '../unoTableVariant';

const LIGHT_BADGE_CLASSES = 'bg-white text-gray-900 ring-2 ring-gray-300 shadow-md';
const DARK_BADGE_CLASSES = 'bg-gray-950 text-pink-300 ring-2 ring-pink-500 shadow-md';

export default function UnoSideBadge({ side }: UnoSideBadgeProps) {
  const isDark = side === 'dark';
  return (
    <span
      role="status"
      aria-label={`${isDark ? 'Dark' : 'Light'} Side in play`}
      className={`inline-flex items-center rounded-full px-5 py-1.5 text-base font-black uppercase tracking-[0.2em] sm:text-lg ${
        isDark ? DARK_BADGE_CLASSES : LIGHT_BADGE_CLASSES
      }`}
    >
      {isDark ? 'Dark Side' : 'Light Side'}
    </span>
  );
}
