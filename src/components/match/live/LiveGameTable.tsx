'use client';

import { liveTableFor } from '@/lib/live/clientRegistry';
import type { LiveTableProps } from '@/lib/live/tableProps';

interface LiveGameTableProps extends LiveTableProps {
  gameKey: string;
}

export default function LiveGameTable({ gameKey, ...tableProps }: LiveGameTableProps) {
  const Table = liveTableFor(gameKey);
  if (!Table) return null;
  return <Table {...tableProps} />;
}
