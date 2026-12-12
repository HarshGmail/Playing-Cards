'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig } from 'framer-motion';
import { MonitorUp } from 'lucide-react';
import LiveChartPanel from '@/components/match/LiveChartPanel';
import RoundMomentOverlay from '@/components/match/RoundMomentOverlay';
import StandingsTable from '@/components/match/StandingsTable';
import WinChancePanel from '@/components/match/WinChancePanel';
import { useRankTransition } from '@/components/match/useRankTransition';
import { useRoundMoment } from '@/components/match/useRoundMoment';
import { decksLabel } from '@/components/match/online/OnlineTable';
import { useStandingMoveQuality } from '@/components/match/online/useStandingMoveQuality';
import LiveGameTable from '@/components/match/live/LiveGameTable';
import RecordsOnTheLine from '@/components/records/RecordsOnTheLine';
import { gameRunsByPlayer } from '@/lib/domain/streaks';
import { useOnlineGameQuery } from '@/lib/queries/onlineShowdown';
import type { LeaderboardEntry, PlayersById, RosterEntry, WinForecast } from '@/types';

type PanelTab = 'standings' | 'showdown' | 'win-chances';

interface HostMatchLayoutProps {
  matchId: string;
  title: string;
  hostId: string;
  viewerId: string | null;
  roster: RosterEntry[];
  playersById: PlayersById;
  roundsPlayed: number;
  deckCount: number;
  gameKey: string;
  gameName: string;
  matchActive: boolean;
  pendingInviteCount: number;
  onRoundScored: () => void;
  onExit: () => void;
  entries: LeaderboardEntry[];
  rounds: Array<{ round: number; scores: Array<{ playerId: string; value: number; wrongShow?: boolean }> }>;
  rankPreference: 'highest-first' | 'lowest-first';
  tiebreakers: string[];
  ended: boolean;
  forecast: WinForecast | null;
  showdownPanel: ReactNode | null;
  showMoveQuality?: boolean;
}

const PANEL_TAB_BUTTON =
  'rounded-md px-3 py-1.5 text-xs font-semibold transition sm:text-sm';
const PANEL_TAB_ACTIVE = 'bg-blue-600 text-white shadow-sm';
const PANEL_TAB_IDLE = 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white';

export default function HostMatchLayout({
  matchId,
  title,
  hostId,
  viewerId,
  roster,
  playersById,
  roundsPlayed,
  deckCount,
  gameKey,
  gameName,
  matchActive,
  pendingInviteCount,
  onRoundScored,
  onExit,
  entries: latestEntries,
  rounds,
  rankPreference,
  tiebreakers,
  ended,
  forecast,
  showdownPanel,
  showMoveQuality = false,
}: HostMatchLayoutProps) {
  const { data: game } = useOnlineGameQuery(matchId, matchActive);
  const moveQualityById = useStandingMoveQuality(matchId, showMoveQuality);
  const table = game?.table ?? null;
  const phase = game?.phase ?? 'idle';
  const turnName = table?.turnPlayerId ? (playersById[table.turnPlayerId]?.name ?? 'Player') : null;

  const { entries, changes } = useRankTransition(matchId, latestEntries);
  const { shown: roundMoment, dismiss: dismissRoundMoment } = useRoundMoment({
    rounds,
    roster,
    rankPreference,
    tiebreakers,
    enabled: !ended,
  });

  const gameStreaks = useMemo(
    () =>
      new Map(
        Array.from(gameRunsByPlayer(rounds, rankPreference), ([playerId, { current }]) => [
          playerId,
          current,
        ])
      ),
    [rounds, rankPreference]
  );
  const nameById = useMemo(() => new Map(roster.map((p) => [p.userId, p.userName])), [roster]);
  const showForecast = !!forecast && !ended;
  const winChanceById = useMemo(
    () =>
      showForecast
        ? new Map(forecast!.players.map((p) => [p.playerId, p.winProbability]))
        : undefined,
    [forecast, showForecast]
  );

  const panelTabs: Array<{ id: PanelTab; label: string }> = [
    { id: 'standings', label: 'Standings' },
    ...(showdownPanel ? [{ id: 'showdown' as const, label: 'Showdown stats' }] : []),
    ...(showForecast ? [{ id: 'win-chances' as const, label: 'Win chances' }] : []),
  ];
  const [requestedTab, setRequestedTab] = useState<PanelTab>('standings');
  const activeTab = panelTabs.some((tab) => tab.id === requestedTab) ? requestedTab : 'standings';

  const roundLine = table
    ? `Round ${table.round} · Lap ${table.lap} · ${decksLabel(table.decks)}`
    : 'Online table';

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-gray-50 px-4 py-3 dark:bg-gray-900 sm:px-6">
      <header className="flex shrink-0 items-center gap-4">
        <h1 className="max-w-[35%] shrink-0 truncate text-2xl font-bold text-gray-900 dark:text-white sm:text-3xl">
          {title}
        </h1>
        <p className="shrink-0 whitespace-nowrap text-sm font-semibold text-gray-700 dark:text-gray-300">
          {roundLine}
        </p>
        {phase === 'playing' && turnName && (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-700 dark:bg-gray-700 dark:text-gray-200">
            {`${turnName}'s turn`}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <RecordsOnTheLine
            matchId={matchId}
            roundsPlayed={rounds.length}
            active={!ended}
            playersById={playersById}
            variant="chips"
          />
        </div>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
        >
          <MonitorUp className="h-4 w-4" aria-hidden />
          Exit host mode
        </button>
      </header>

      <div className="mt-3 grid min-h-0 flex-1 grid-rows-[minmax(0,45fr)_minmax(0,55fr)] gap-3">
        <div className="grid min-h-0 grid-cols-[minmax(0,60fr)_minmax(0,40fr)] grid-rows-[minmax(0,1fr)] gap-3">
          <div className="min-h-0 min-w-0 overflow-hidden">
            <LiveGameTable
              gameKey={gameKey}
              matchId={matchId}
              hostId={hostId}
              viewerId={viewerId}
              roster={roster}
              playersById={playersById}
              roundsPlayed={roundsPlayed}
              deckCount={deckCount}
              matchActive={matchActive}
              pendingInviteCount={pendingInviteCount}
              onRoundScored={onRoundScored}
              gameName={gameName}
              hostMode
            />
          </div>
          <aside className="flex min-h-0 min-w-0 flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
            <div
              role="tablist"
              aria-label="Match panels"
              className="inline-flex shrink-0 self-start rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900/60"
            >
              {panelTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setRequestedTab(tab.id)}
                  className={`${PANEL_TAB_BUTTON} ${activeTab === tab.id ? PANEL_TAB_ACTIVE : PANEL_TAB_IDLE}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div role="tabpanel" className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {activeTab === 'standings' && (
                <MotionConfig reducedMotion="user">
                  <LayoutGroup id={`host-standings-${matchId}`}>
                    <StandingsTable
                      entries={entries}
                      playersById={playersById}
                      changes={changes}
                      gameStreaks={gameStreaks}
                      winChanceById={winChanceById}
                      moveQualityById={moveQualityById}
                      dense
                    />
                  </LayoutGroup>
                </MotionConfig>
              )}
              {activeTab === 'showdown' && showdownPanel}
              {activeTab === 'win-chances' && forecast && (
                <WinChancePanel forecast={forecast} playersById={playersById} nameById={nameById} />
              )}
            </div>
          </aside>
        </div>

        <div className="flex min-h-0 flex-col">
          <LiveChartPanel
            matchId={matchId}
            showLaps
            entries={entries}
            rounds={rounds}
            players={roster}
            playersById={playersById}
            rankPreference={rankPreference}
            tiebreakers={tiebreakers}
            ended={ended}
            fullscreen={false}
            fillHeight
          />
        </div>
      </div>

      <AnimatePresence>
        {roundMoment && (
          <RoundMomentOverlay
            key={roundMoment.round}
            moment={roundMoment.moment}
            round={roundMoment.round}
            playersById={playersById}
            onDone={dismissRoundMoment}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
