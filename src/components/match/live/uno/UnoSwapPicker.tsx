'use client';

interface SwapOption {
  playerId: string;
  name: string;
}

interface UnoSwapPickerProps {
  title: string;
  options: SwapOption[];
  busy: boolean;
  onPick: (playerId: string) => void;
}

export default function UnoSwapPicker({ title, options, busy, onPick }: UnoSwapPickerProps) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-600 dark:bg-gray-800">
      <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">{title}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {options.map((option) => (
          <button
            key={option.playerId}
            type="button"
            onClick={() => onPick(option.playerId)}
            disabled={busy}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
          >
            {option.name}
          </button>
        ))}
      </div>
    </div>
  );
}
