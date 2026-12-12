import { useEffect, useRef, useState } from 'react';
import {
  insertionIndexAtX,
  moveCardBetweenRows,
  rowIndexAtY,
  type VerticalSpan,
} from '@/lib/cards/handRows';

const DROP_ROW_PADDING_PX = 12;

export const DROP_ROW_CLASS =
  'rounded-xl bg-sky-400/15 ring-2 ring-sky-400/70 motion-safe:transition-colors dark:bg-sky-300/15 dark:ring-sky-300/60';

export interface PagePoint {
  x: number;
  y: number;
}

interface DragEndOptions {
  reorderWithinRow: boolean;
}

interface HandRowDragOptions {
  cards: string[];
  rowCapacity: number;
  onReorder: (cards: string[]) => void;
}

function pageVerticalSpan(element: Element): VerticalSpan {
  const box = element.getBoundingClientRect();
  return { top: box.top + window.scrollY, bottom: box.bottom + window.scrollY };
}

function pageCentreX(element: Element): number {
  const box = element.getBoundingClientRect();
  return box.left + box.width / 2 + window.scrollX;
}

export function useHandRowDrag({ cards, rowCapacity, onReorder }: HandRowDragOptions) {
  const rowElements = useRef<(HTMLElement | null)[]>([]);
  const latest = useRef({ cards, rowCapacity, onReorder });
  const dragJustEnded = useRef(false);
  const [dropRowIndex, setDropRowIndex] = useState<number | null>(null);

  useEffect(() => {
    latest.current = { cards, rowCapacity, onReorder };
  });

  const registerRow = (rowIndex: number) => (element: HTMLElement | null) => {
    rowElements.current[rowIndex] = element;
  };

  const rowIndexAt = (point: PagePoint): number | null => {
    const spans = rowElements.current.map((element) =>
      element ? pageVerticalSpan(element) : null
    );
    return rowIndexAtY(point.y, spans, DROP_ROW_PADDING_PX);
  };

  const onCardDrag = (fromRow: number, point: PagePoint) => {
    const targetRow = rowIndexAt(point);
    setDropRowIndex(targetRow === fromRow ? null : targetRow);
  };

  const onCardDragEnd = (
    card: string,
    fromRow: number,
    fromIndex: number,
    point: PagePoint,
    { reorderWithinRow }: DragEndOptions
  ) => {
    dragJustEnded.current = true;
    setDropRowIndex(null);

    const targetRow = rowIndexAt(point);
    if (targetRow === null) return;
    const isSameRow = targetRow === fromRow;
    if (isSameRow && !reorderWithinRow) return;

    const rowElement = rowElements.current[targetRow];
    if (!rowElement) return;

    const { cards: currentCards, rowCapacity: capacity, onReorder: reorder } = latest.current;
    const centresWithoutDragged = Array.from(rowElement.children, pageCentreX).filter(
      (_, index) => !(isSameRow && index === fromIndex)
    );
    const toIndex = insertionIndexAtX(point.x, centresWithoutDragged);
    reorder(moveCardBetweenRows(currentCards, card, fromRow, targetRow, toIndex, capacity));
  };

  const resetTapGuard = () => {
    dragJustEnded.current = false;
  };

  const handleCardTap = (select: () => void) => {
    if (dragJustEnded.current) return;
    select();
  };

  return {
    dropRowIndex,
    registerRow,
    onCardDrag,
    onCardDragEnd,
    resetTapGuard,
    handleCardTap,
  };
}
