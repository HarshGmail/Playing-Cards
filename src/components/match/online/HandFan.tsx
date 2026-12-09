'use client';

import { useRef, type Ref } from 'react';
import { AnimatePresence, Reorder } from 'framer-motion';
import {
  showdownCardLabel,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import PlayingCard from './PlayingCard';

const SELECTED_LIFT_PX = -16;
const CARD_SPRING = { type: 'spring', stiffness: 520, damping: 32 } as const;

interface HandFanProps {
  cards: ShowdownCardCode[];
  selected: ShowdownCardCode[];
  highlighted: ShowdownCardCode[];
  jokerRank: ShowdownRank | null;
  interactive: boolean;
  onToggle: (card: ShowdownCardCode) => void;
  onReorder: (cards: ShowdownCardCode[]) => void;
  handRef: Ref<HTMLDivElement>;
}

function overlapFor(count: number): string {
  if (count <= 7) return '-ml-4 sm:-ml-2';
  if (count <= 9) return '-ml-6 sm:-ml-4';
  if (count <= 12) return '-ml-8 sm:-ml-6';
  return '-ml-9 sm:-ml-8';
}

export default function HandFan({
  cards,
  selected,
  highlighted,
  jokerRank,
  interactive,
  onToggle,
  onReorder,
  handRef,
}: HandFanProps) {
  const overlap = overlapFor(cards.length);
  const dragJustEnded = useRef(false);

  const handleTap = (card: ShowdownCardCode) => {
    if (dragJustEnded.current) return;
    onToggle(card);
  };

  return (
    <div
      ref={handRef}
      className="flex min-h-[6.5rem] items-end justify-center px-2 pt-4 sm:min-h-[7.5rem]"
    >
      <Reorder.Group
        as="div"
        axis="x"
        values={cards}
        onReorder={onReorder}
        className="flex items-end justify-center"
      >
        <AnimatePresence initial={false}>
          {cards.map((card, index) => {
            const isSelected = selected.includes(card);
            return (
              <Reorder.Item
                key={card}
                as="button"
                value={card}
                type="button"
                dragListener={interactive}
                disabled={!interactive}
                onPointerDown={() => {
                  dragJustEnded.current = false;
                }}
                onDragEnd={() => {
                  dragJustEnded.current = true;
                }}
                onClick={() => handleTap(card)}
                aria-pressed={isSelected}
                aria-label={`${showdownCardLabel(card)}${isSelected ? ', selected' : ''}`}
                className={`${index === 0 ? '' : overlap} rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 disabled:cursor-default`}
                initial={{ y: 60, opacity: 0 }}
                animate={{ y: isSelected ? SELECTED_LIFT_PX : 0, opacity: 1 }}
                exit={{ y: -60, opacity: 0 }}
                transition={CARD_SPRING}
                whileHover={interactive ? { y: isSelected ? SELECTED_LIFT_PX : -6 } : undefined}
              >
                <PlayingCard
                  code={card}
                  size="hand"
                  jokerRank={jokerRank}
                  selected={isSelected}
                  highlighted={highlighted.includes(card)}
                />
              </Reorder.Item>
            );
          })}
        </AnimatePresence>
      </Reorder.Group>
    </div>
  );
}
