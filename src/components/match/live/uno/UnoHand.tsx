'use client';

import { motion } from 'framer-motion';
import type { UnoSide } from '@/lib/live/uno/core/faces';
import { splitHandIntoRows } from '@/lib/cards/handRows';
import { useHandRowCapacity } from '@/lib/hooks/useHandRowCapacity';
import { DROP_ROW_CLASS, useHandRowDrag } from '@/lib/hooks/useHandRowDrag';
import SideTurn from './SideTurn';
import UnoCardFace, { type UnoFace } from './UnoCardFace';
import { frameForSide } from './unoCardFrame';
import { unoCardLabel } from './unoCopy';

const SELECTED_LIFT_PX = -16;
const HOVER_LIFT_PX = -4;
const CARD_SPRING = { type: 'spring', stiffness: 520, damping: 32 } as const;
const ROW_GAP_CLASS = 'gap-3';
const NO_REORDER = () => {};

function overlapFor(count: number): string {
  if (count <= 7) return '-ml-4 sm:-ml-2';
  if (count <= 9) return '-ml-6 sm:-ml-4';
  if (count <= 12) return '-ml-8 sm:-ml-6';
  return '-ml-9 sm:-ml-8';
}

interface UnoHandProps {
  hand: string[];
  playable: string[];
  selected: string | null;
  interactive: boolean;
  onSelect: (code: string) => void;
  onReorder?: (hand: string[]) => void;
  faceOf?: (code: string) => UnoFace;
  side?: UnoSide;
}

const plainFace = (code: string): UnoFace => ({ code });

export default function UnoHand({
  hand,
  playable,
  selected,
  interactive,
  onSelect,
  onReorder,
  faceOf = plainFace,
  side,
}: UnoHandProps) {
  const frame = side === undefined ? 'black' : frameForSide(side);
  const rowCapacity = useHandRowCapacity();
  const rows = splitHandIntoRows(hand, rowCapacity);
  const reorderable = interactive && onReorder !== undefined;
  const drag = useHandRowDrag({ cards: hand, rowCapacity, onReorder: onReorder ?? NO_REORDER });

  return (
    <div className="flex min-h-[6.5rem] items-end justify-center px-2 pt-4 sm:min-h-[7.5rem]">
      <SideTurn key={side ?? 'classic'} side={side}>
        <div className={`flex flex-col items-center ${ROW_GAP_CLASS}`}>
          {rows.map((row, rowIndex) => {
            const overlap = overlapFor(row.length);
            const dropClass = drag.dropRowIndex === rowIndex ? DROP_ROW_CLASS : '';
            return (
              <div
                key={rowIndex}
                ref={drag.registerRow(rowIndex)}
                className={`flex items-end justify-center ${dropClass}`}
              >
                {row.map((code, index) => {
                  const isSelected = selected === code;
                  const isPlayable = interactive && playable.includes(code);
                  const face = faceOf(code);
                  return (
                    <motion.button
                      key={`${code}-${index}`}
                      type="button"
                      drag={reorderable}
                      dragSnapToOrigin
                      onPointerDown={drag.resetTapGuard}
                      onDrag={(_event, info) => drag.onCardDrag(rowIndex, info.point)}
                      onDragEnd={(_event, info) =>
                        drag.onCardDragEnd(code, rowIndex, index, info.point, {
                          reorderWithinRow: true,
                        })
                      }
                      onClick={() => drag.handleCardTap(() => onSelect(code))}
                      disabled={!interactive}
                      aria-pressed={isSelected}
                      aria-label={`${face.label ?? unoCardLabel(code)}${isPlayable ? ', playable' : ''}${isSelected ? ', selected' : ''}`}
                      className={`${index === 0 ? '' : overlap} rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 disabled:cursor-default`}
                      animate={{ y: isSelected ? SELECTED_LIFT_PX : 0 }}
                      whileHover={
                        interactive
                          ? { y: isSelected ? SELECTED_LIFT_PX : HOVER_LIFT_PX }
                          : undefined
                      }
                      transition={CARD_SPRING}
                    >
                      <UnoCardFace
                        {...face}
                        size="hand"
                        selected={isSelected}
                        playable={isPlayable}
                        dimmed={interactive && !isPlayable}
                        frame={frame}
                        side={side}
                      />
                    </motion.button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </SideTurn>
    </div>
  );
}
