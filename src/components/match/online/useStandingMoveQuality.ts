'use client';

import { useMemo } from 'react';
import { matchMoveQuality } from '@/lib/domain/moveQuality';
import {
  hasScoredMoves,
  isShownRound,
  standingMoveQualityByPlayer,
  type StandingMoveQualityView,
} from '@/lib/domain/moveQualityStandings';
import { useOnlineRoundHistoryQuery } from '@/lib/queries/onlineShowdown';

export function useStandingMoveQuality(
  matchId: string,
  enabled: boolean
): Map<string, StandingMoveQualityView> | undefined {
  const { data: rounds } = useOnlineRoundHistoryQuery(matchId, enabled);
  return useMemo(() => {
    if (rounds === undefined) return undefined;
    const rows = matchMoveQuality(rounds.filter(isShownRound));
    return hasScoredMoves(rows) ? standingMoveQualityByPlayer(rows) : undefined;
  }, [rounds]);
}
