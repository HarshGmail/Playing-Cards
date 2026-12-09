'use client';

import type { LiveTableProps } from '@/lib/live/tableProps';
import { parseUnoCard, type UnoCard } from '@/lib/live/uno/core/cards';
import { flipHandScore } from '@/lib/live/uno/flip/scoring';
import UnoLiveTable from '../UnoLiveTable';
import type { UnoTableVariant } from '../unoTableVariant';
import UnoSideBadge from './UnoSideBadge';

function cardsOf(codes: readonly string[]): UnoCard[] {
  return codes.flatMap((code) => {
    const card = parseUnoCard(code);
    return card ? [card] : [];
  });
}

export const UNO_FLIP_TABLE_VARIANT: UnoTableVariant = {
  hasSides: true,
  SideBadge: UnoSideBadge,
  pointsOf: (hand, side) => flipHandScore(cardsOf(hand), side),
};

export default function UnoFlipLiveTable(props: LiveTableProps) {
  return <UnoLiveTable {...props} variant={UNO_FLIP_TABLE_VARIANT} />;
}
