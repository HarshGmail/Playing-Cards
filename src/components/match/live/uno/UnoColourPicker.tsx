'use client';

import type { UnoColour } from '@/lib/live/uno/core/cards';
import { COLOUR_NAME } from './unoCopy';

const PICKER_COLOURS: UnoColour[] = ['red', 'yellow', 'green', 'blue'];

const SWATCH_CLASSES: Record<UnoColour, string> = {
  red: 'bg-red-600',
  yellow: 'bg-yellow-400',
  green: 'bg-green-600',
  blue: 'bg-blue-600',
};

interface UnoColourPickerProps {
  title: string;
  busy: boolean;
  onPick: (colour: UnoColour) => void;
}

export default function UnoColourPicker({ title, busy, onPick }: UnoColourPickerProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-600 dark:bg-gray-800">
      <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{title}</p>
      <div className="flex gap-3">
        {PICKER_COLOURS.map((colour) => (
          <button
            key={colour}
            type="button"
            onClick={() => onPick(colour)}
            disabled={busy}
            aria-label={COLOUR_NAME[colour]}
            className={`h-9 w-9 rounded-full ring-2 ring-white shadow transition hover:scale-105 disabled:opacity-50 dark:ring-gray-700 ${SWATCH_CLASSES[colour]}`}
          />
        ))}
      </div>
    </div>
  );
}
