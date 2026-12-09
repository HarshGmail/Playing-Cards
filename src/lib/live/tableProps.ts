import type { PlayersById, RosterEntry } from '@/types';

export interface LiveTableProps {
  matchId: string;
  hostId: string;
  viewerId: string | null;
  roster: RosterEntry[];
  playersById: PlayersById;
  roundsPlayed: number;
  deckCount: number;
  matchActive: boolean;
  pendingInviteCount: number;
  onRoundScored: () => void;
  gameName: string;
  hostMode?: boolean;
}
