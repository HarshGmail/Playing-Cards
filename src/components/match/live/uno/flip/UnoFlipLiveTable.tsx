'use client';

import type { LiveTableProps } from '@/lib/live/tableProps';
import UnoLiveTable from '../UnoLiveTable';
import { FLIP_UNO_TABLE_VARIANT } from '../unoTableVariant';

export default function UnoFlipLiveTable(props: LiveTableProps) {
  return <UnoLiveTable {...props} variant={FLIP_UNO_TABLE_VARIANT} />;
}
