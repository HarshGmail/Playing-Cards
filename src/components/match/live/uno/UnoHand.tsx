'use client';

import type { UnoSide } from '@/lib/live/uno/core/faces';
import { splitHandIntoRows } from '@/lib/cards/handRows';
import { useHandRowCapacity } from '@/lib/hooks/useHandRowCapacity';
import SideTurn from './SideTurn';
import UnoCardFace, { type UnoFace } from './UnoCardFace';
import { frameForSide } from './unoCardFrame';
import { unoCardLabel } from './unoCopy';

const SELECTED_LIFT_CLASS = '-translate-y-4';
const HOVER_LIFT_CLASS = 'hover:-translate-y-1';
const ROW_GAP_CLASS = 'gap-3';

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
  faceOf = plainFace,
  side,
}: UnoHandProps) {
  const frame = side === undefined ? 'black' : frameForSide(side);
  const rowCapacity = useHandRowCapacity();
  const rows = splitHandIntoRows(hand, rowCapacity);
  return (
    <div className="flex min-h-[6.5rem] items-end justify-center px-2 pt-4 sm:min-h-[7.5rem]">
      <SideTurn key={side ?? 'classic'} side={side}>
        <div className={`flex flex-col items-center ${ROW_GAP_CLASS}`}>
          {rows.map((row, rowIndex) => {
            const overlap = overlapFor(row.length);
            return (
              <div key={rowIndex} className="flex items-end justify-center">
                {row.map((code, index) => {
                  const isSelected = selected === code;
                  const isPlayable = interactive && playable.includes(code);
                  const face = faceOf(code);
                  return (
                    <button
                      key={`${code}-${index}`}
                      type="button"
                      onClick={() => onSelect(code)}
                      disabled={!interactive}
                      aria-pressed={isSelected}
                      aria-label={`${face.label ?? unoCardLabel(code)}${isPlayable ? ', playable' : ''}${isSelected ? ', selected' : ''}`}
                      className={`${index === 0 ? '' : overlap} rounded-lg transition-transform focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 disabled:cursor-default ${
                        isSelected ? SELECTED_LIFT_CLASS : interactive ? HOVER_LIFT_CLASS : ''
                      }`}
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
                    </button>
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
