import type { ComponentType } from 'react';
import LeastCountTable from '@/components/match/live/leastCount/LeastCountTable';
import OnlineTable from '@/components/match/online/OnlineTable';
import UnoLiveTable from '@/components/match/live/uno/UnoLiveTable';
import { isLiveGameKey, type LiveGameKey } from './gameKeys';
import type { LiveTableProps } from './tableProps';

const CLIENT_LIVE_TABLES: Record<LiveGameKey, ComponentType<LiveTableProps>> = {
  'least-showdown': OnlineTable,
  'least-count': LeastCountTable,
  uno: UnoLiveTable,
};

export function liveTableFor(key: string | null | undefined): ComponentType<LiveTableProps> | null {
  return isLiveGameKey(key) ? CLIENT_LIVE_TABLES[key] : null;
}
