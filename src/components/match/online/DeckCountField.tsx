'use client';

import { CARDS_PER_DECK, MAX_DECK_COUNT, PRINTED_JOKERS_PER_DECK } from '@/lib/cards/showdownCards';

interface DeckCountFieldProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  fieldClassName: string;
  labelClassName: string;
}

const DECK_OPTIONS = Array.from({ length: MAX_DECK_COUNT }, (_, index) => index + 1);

export default function DeckCountField({
  id,
  value,
  onChange,
  hint,
  fieldClassName,
  labelClassName,
}: DeckCountFieldProps) {
  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        Decks
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={fieldClassName}
      >
        {DECK_OPTIONS.map((decks) => (
          <option key={decks} value={decks}>
            {decks} {decks === 1 ? 'deck' : 'decks'} ({decks * CARDS_PER_DECK} cards)
          </option>
        ))}
      </select>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
        Each deck is 52 cards plus {PRINTED_JOKERS_PER_DECK} printed jokers. More decks allow
        identical pairs.
        {hint ? ` ${hint}` : ''}
      </p>
    </div>
  );
}
