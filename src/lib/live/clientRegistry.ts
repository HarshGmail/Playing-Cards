import type { ComponentType } from 'react';
import OnlineTable from '@/components/match/online/OnlineTable';
import { isLiveGameKey, type LiveGameKey } from './gameKeys';
import type { LiveTableProps } from './tableProps';

const CLIENT_LIVE_TABLES: Record<LiveGameKey, ComponentType<LiveTableProps>> = {
  'least-showdown': OnlineTable,
};

export function liveTableFor(key: string | null | undefined): ComponentType<LiveTableProps> | null {
  return isLiveGameKey(key) ? CLIENT_LIVE_TABLES[key] : null;
}
