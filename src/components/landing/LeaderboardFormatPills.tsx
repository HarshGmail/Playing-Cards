import type { PublicRatedFormat } from '@/lib/games/publicLeaderboardFormats';

const PILL_BASE_CLASSES = 'rounded-full border px-3 py-1 text-sm font-medium transition-colors';
const PILL_SELECTED_CLASSES = 'border-blue-600 bg-blue-600 text-white';
const PILL_IDLE_CLASSES =
  'border-gray-300 text-gray-700 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800';

interface LeaderboardFormatPillsProps {
  formats: PublicRatedFormat[];
  selectedKey: string;
  onSelect: (key: string) => void;
}

export default function LeaderboardFormatPills({ formats, selectedKey, onSelect }: LeaderboardFormatPillsProps) {
  return (
    <div role="group" aria-label="Rating format" className="flex flex-wrap gap-2">
      {formats.map((format) => {
        const isSelected = format.key === selectedKey;
        return (
          <button
            key={format.key}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(format.key)}
            className={`${PILL_BASE_CLASSES} ${isSelected ? PILL_SELECTED_CLASSES : PILL_IDLE_CLASSES}`}
          >
            {format.label}
          </button>
        );
      })}
    </div>
  );
}
