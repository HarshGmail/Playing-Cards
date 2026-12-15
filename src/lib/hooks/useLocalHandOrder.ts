import { useState } from 'react';
import { mergeHandOrderWithCopies } from '@/lib/cards/handOrder';

interface SavedHandOrder {
  dealNumber: number | null;
  order: string[];
}

export function useLocalHandOrder(dealNumber: number | null, hand: string[]) {
  const [saved, setSaved] = useState<SavedHandOrder>({ dealNumber: null, order: [] });
  const savedOrder = saved.dealNumber === dealNumber ? saved.order : [];

  return {
    orderedHand: mergeHandOrderWithCopies(savedOrder, hand),
    saveOrder: (order: string[]) => setSaved({ dealNumber, order }),
  };
}
