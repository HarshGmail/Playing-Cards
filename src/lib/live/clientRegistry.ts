import type { ComponentType } from 'react';
import LeastCountTable from '@/components/match/live/leastCount/LeastCountTable';
import OnlineTable from '@/components/match/online/OnlineTable';
import UnoLiveTable from '@/components/match/live/uno/UnoLiveTable';
import NoMercyLiveTable from '@/components/match/live/uno/noMercy/NoMercyLiveTable';
import LiarsLiveTable from '@/components/match/live/uno/liars/LiarsLiveTable';
import UnoFlipLiveTable from '@/components/match/live/uno/flip/UnoFlipLiveTable';
import { isLiveGameKey, type LiveGameKey } from './gameKeys';
import type { LiveTableProps } from './tableProps';

const CLIENT_LIVE_TABLES: Record<LiveGameKey, ComponentType<LiveTableProps>> = {
  'least-showdown': OnlineTable,
  'least-count': LeastCountTable,
  uno: UnoLiveTable,
  'uno-no-mercy': NoMercyLiveTable,
  'liar-s-uno': LiarsLiveTable,
  'uno-flip': UnoFlipLiveTable,
};

export function liveTableFor(key: string | null | undefined): ComponentType<LiveTableProps> | null {
  return isLiveGameKey(key) ? CLIENT_LIVE_TABLES[key] : null;
}
