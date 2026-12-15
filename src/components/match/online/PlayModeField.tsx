'use client';

import { Globe, PenLine, type LucideIcon } from 'lucide-react';
import type { PlayMode } from '@/lib/games/playMode';

interface PlayModeOption {
  mode: PlayMode;
  title: string;
  detail: string;
  Icon: LucideIcon;
}

const PLAY_MODE_OPTIONS: PlayModeOption[] = [
  {
    mode: 'track',
    title: 'Track scores',
    detail: 'Play with real cards and type in each round.',
    Icon: PenLine,
  },
  {
    mode: 'online',
    title: 'Play online',
    detail: 'The app shuffles, deals and runs every turn.',
    Icon: Globe,
  },
];

interface PlayModeFieldProps {
  value: PlayMode;
  onChange: (mode: PlayMode) => void;
  labelClassName: string;
  legend?: string;
  disabledModes?: PlayMode[];
}

const DEFAULT_LEGEND = 'How are you playing?';

export default function PlayModeField({
  value,
  onChange,
  labelClassName,
  legend = DEFAULT_LEGEND,
  disabledModes = [],
}: PlayModeFieldProps) {
  return (
    <fieldset>
      <legend className={labelClassName}>{legend}</legend>
      <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
        {PLAY_MODE_OPTIONS.map(({ mode, title, detail, Icon }) => {
          const active = value === mode;
          const disabled = disabledModes.includes(mode);
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(mode)}
              className={`flex items-start gap-3 rounded-lg border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600 dark:border-blue-400 dark:bg-blue-900/30 dark:ring-blue-400'
                  : 'border-gray-300 bg-white hover:border-gray-400 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-gray-500'
              }`}
            >
              <Icon
                className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400"
                aria-hidden
              />
              <span>
                <span className="block font-semibold text-gray-900 dark:text-white">{title}</span>
                <span className="block text-sm text-gray-600 dark:text-gray-400">{detail}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
