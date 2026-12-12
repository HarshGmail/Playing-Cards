'use client';

import type { Ref } from 'react';
import { AnimatePresence, Reorder } from 'framer-motion';
import { replaceHandRow, splitHandIntoRows } from '@/lib/cards/handRows';
import {
  showdownCardLabel,
  type ShowdownCardCode,
  type ShowdownRank,
} from '@/lib/cards/showdownCards';
import { useHandRowCapacity } from '@/lib/hooks/useHandRowCapacity';
import { DROP_ROW_CLASS, useHandRowDrag } from '@/lib/hooks/useHandRowDrag';
import PlayingCard from './PlayingCard';

const SELECTED_LIFT_PX = -16;
const CARD_SPRING = { type: 'spring', stiffness: 520, damping: 32 } as const;
const ROW_GAP_CLASS = 'gap-3';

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
  const rowCapacity = useHandRowCapacity();
  const rows = splitHandIntoRows(cards, rowCapacity);
  const drag = useHandRowDrag({ cards, rowCapacity, onReorder });

  return (
    <div
      ref={handRef}
      className="flex min-h-[6.5rem] items-end justify-center px-2 pt-4 sm:min-h-[7.5rem]"
    >
      <div className={`flex flex-col items-center ${ROW_GAP_CLASS}`}>
        {rows.map((row, rowIndex) => {
          const overlap = overlapFor(row.length);
          const dropClass = drag.dropRowIndex === rowIndex ? DROP_ROW_CLASS : '';
          return (
            <Reorder.Group
              key={rowIndex}
              as="div"
              ref={drag.registerRow(rowIndex)}
              axis="x"
              values={row}
              onReorder={(reordered: ShowdownCardCode[]) =>
                onReorder(replaceHandRow(rows, rowIndex, reordered))
              }
              className={`flex items-end justify-center ${dropClass}`}
            >
              <AnimatePresence initial={false}>
                {row.map((card, index) => {
                  const isSelected = selected.includes(card);
                  return (
                    <Reorder.Item
                      key={card}
                      as="button"
                      value={card}
                      type="button"
                      drag={interactive}
                      dragListener={interactive}
                      disabled={!interactive}
                      onPointerDown={drag.resetTapGuard}
                      onDrag={(_event, info) => drag.onCardDrag(rowIndex, info.point)}
                      onDragEnd={(_event, info) =>
                        drag.onCardDragEnd(card, rowIndex, index, info.point, {
                          reorderWithinRow: false,
                        })
                      }
                      onClick={() => drag.handleCardTap(() => onToggle(card))}
                      aria-pressed={isSelected}
                      aria-label={`${showdownCardLabel(card)}${isSelected ? ', selected' : ''}`}
                      className={`${index === 0 ? '' : overlap} rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 disabled:cursor-default`}
                      initial={{ y: 60, opacity: 0 }}
                      animate={{ y: isSelected ? SELECTED_LIFT_PX : 0, opacity: 1 }}
                      exit={{ y: -60, opacity: 0 }}
                      transition={CARD_SPRING}
                      whileHover={
                        interactive ? { y: isSelected ? SELECTED_LIFT_PX : -6 } : undefined
                      }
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
          );
        })}
      </div>
    </div>
  );
}
