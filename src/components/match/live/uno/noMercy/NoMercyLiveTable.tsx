'use client';

import type { LiveTableProps } from '@/lib/live/tableProps';
import UnoLiveTable from '../UnoLiveTable';
import { NO_MERCY_UNO_TABLE_VARIANT } from '../unoTableVariant';

export default function NoMercyLiveTable(props: LiveTableProps) {
  return <UnoLiveTable {...props} variant={NO_MERCY_UNO_TABLE_VARIANT} />;
}
