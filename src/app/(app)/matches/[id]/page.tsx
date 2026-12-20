'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/hooks/useAuth';
import { useUIStore } from '@/lib/store/uiStore';
import { matchKeys } from '@/lib/queries/keys';
import { useRealtimeMatch } from '@/lib/realtime/useRealtime';
import type { PlayersById } from '@/types';
import {
  useMatchQuery,
  useMatchStateQuery,
  useMatchRoundsQuery,
  useSubmitRoundMutation,
  useEditRoundMutation,
  useEndMatchMutation,
  useResumeMatchMutation,
  useWinForecastQuery,
  useRoundOutboxSync,
  invalidateLiveMatch,
} from '@/lib/queries/matchDetail';
import type { SubmittedScore } from '@/lib/domain/optimisticRound';
import { newClientRoundId } from '@/lib/domain/roundOutbox';
import { isLeastShowdown } from '@/lib/games/catalog';
import OfflineRoundsBanner from '@/components/match/OfflineRoundsBanner';
import ShowdownPanel from '@/components/match/ShowdownPanel';
import LeaderboardSection from '@/components/match/LeaderboardSection';
import Scoreboard from '@/components/match/Scoreboard';
import RoundForm from '@/components/match/RoundForm';
import SubmittedRounds from '@/components/match/SubmittedRounds';
import RosterPanel from '@/components/match/RosterPanel';
import ShareMatchButton from '@/components/match/ShareMatchButton';
import MatchRecapButton from '@/components/match/MatchRecapButton';
import JoinRequestsPanel from '@/components/match/JoinRequestsPanel';
import MatchSettingsModal from '@/components/match/MatchSettingsModal';
import EditRoundModal from '@/components/match/EditRoundModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Confetti from '@/components/effects/Confetti';
import { useHoldCelebrations, useMatchCelebration } from '@/components/effects/useMatchCelebration';
import MatchSpotlights from '@/components/match/MatchSpotlights';
import WaitingForPlayers from '@/components/match/WaitingForPlayers';
import LiveGameTable from '@/components/match/live/LiveGameTable';
import HostMatchLayout from '@/components/match/HostMatchLayout';
import { deckCountOf, isOnlinePlay, liveGameKeyFor } from '@/lib/games/playMode';
import { gameDisplayName, rulesPathFor, toGameType } from '@/lib/games/catalog';
import { useFullscreen } from '@/lib/hooks/useFullscreen';
import { clearRoundDraft } from '@/lib/hooks/useLocalStorageRoundScores';
import { Eye, Maximize, Minimize, MonitorUp, Settings } from 'lucide-react';
import {
  showsSpectatorsSeeHandsBadge,
  SPECTATORS_SEE_HANDS_LABEL,
} from '@/lib/domain/spectatorSettings';

const CONFETTI_AFTER_CEREMONY_MS = 900;

const LIVE_TAB = 'live';
const HOST_VIEW_PARAM = 'view';
const HOST_VIEW_VALUE = 'host';
const LEGACY_TV_VIEW_VALUE = 'tv';

export default function MatchPage() {
  const params = useParams();
  const matchId = params.id as string;
  useRealtimeMatch(matchId);
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const { addToast } = useUIStore();
  const [tab, setTab] = useState(LIVE_TAB);
  const fullscreen = useFullscreen();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedView = searchParams.get(HOST_VIEW_PARAM);
  const hostRequested = requestedView === HOST_VIEW_VALUE || requestedView === LEGACY_TV_VIEW_VALUE;
  const [editingRound, setEditingRound] = useState<number | null>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [confirmingResume, setConfirmingResume] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const { data: match, isLoading: matchLoading, error: matchError } = useMatchQuery(matchId);
  const { data: state, isLoading: stateLoading } = useMatchStateQuery(matchId);
  const { data: rounds = [], isLoading: roundsLoading } = useMatchRoundsQuery(matchId);

  const submitRoundMutation = useSubmitRoundMutation(matchId);
  const editRoundMutation = useEditRoundMutation(matchId);
  const endMatchMutation = useEndMatchMutation(matchId);
  const resumeMatchMutation = useResumeMatchMutation(matchId);
  const { data: forecast } = useWinForecastQuery(
    matchId,
    match?.version ?? 0,
    !!match && match.status === 'active' && !!match.targetRounds
  );

  const showRejectedRound = useCallback(
    (message: string) => addToast({ type: 'error', message: `A round saved offline was not recorded: ${message}` }),
    [addToast]
  );
  const outbox = useRoundOutboxSync(matchId, showRejectedRound);

  const loading = matchLoading || stateLoading || roundsLoading;
  const error = matchError?.message || '';

  const viewerWon =
    match?.status === 'ended' &&
    !!user &&
    !!state?.leaderboard.some(
      (entry) => entry.playerId === user.id && entry.position === 1 && !entry.isDnf
    );
  const endInProgress = confirmingEnd || endMatchMutation.isPending;
  useHoldCelebrations(endInProgress);
  const celebrating = useMatchCelebration({
    matchId,
    ready: !loading && !authLoading && !!match && !!state,
    viewerWon,
  });

  const handleRoundSubmit = (scores: SubmittedScore[]) => {
    if (!match || !user) return;
    const submittedRound = match.roundsPlayed + 1;
    submitRoundMutation.mutate(
      { scores, clientRoundId: newClientRoundId() },
      {
        onSuccess: (result) => {
          clearRoundDraft({ matchId, userId: user.id, round: submittedRound });
          if (result.queued) {
            addToast({
              type: 'info',
              message: `No connection. Round ${submittedRound} is saved on this device and will sync when you're back online.`,
            });
          }
        },
        onError: (submitError) =>
          addToast({
            type: 'error',
            message: `${submitError.message || 'Could not submit the round.'} Your scores are back in the form.`,
          }),
      }
    );
  };

  const handleRoundEdit = async (round: number, scores: any[], dnfPlayerIds: string[]) => {
    await editRoundMutation.mutateAsync({ round, scores, dnfPlayerIds });
  };

  /**
   * RosterPanel PATCHes the roster directly, outside the mutation hooks, so it
   * has no cache of its own to invalidate. matchKeys.detail is a prefix of the
   * state and rounds keys, so this one call refreshes all three.
   */
  const handleRosterChange = () => {
    queryClient.invalidateQueries({ queryKey: matchKeys.detail(matchId) });
  };

  const handleOnlineRoundScored = useCallback(() => {
    invalidateLiveMatch(queryClient, matchId);
  }, [queryClient, matchId]);

  const handleEndMatch = () => {
    setConfirmingEnd(false);
    endMatchMutation.mutate(undefined, {
      onError: () =>
        addToast({ type: 'error', message: 'Could not end the match. Try again.' }),
    });
  };

  const handleResumeMatch = () => {
    resumeMatchMutation.mutate(undefined, {
      onSuccess: () => setConfirmingResume(false),
      onError: () =>
        addToast({ type: 'error', message: 'Could not resume the match. Try again.' }),
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4 flex items-center justify-center">
        <p className="text-gray-600 dark:text-gray-400">Loading match...</p>
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 px-4 flex items-center justify-center">
        <p className="text-red-600">{error || 'Match not found'}</p>
      </div>
    );
  }

  const playerNames = Object.fromEntries(
    match.roster.map((r: any) => [r.userId, r.userName])
  );

  /**
   * Identity for every player in this match, keyed by userId. Leaderboard
   * entries, scoreboard rows and podium places all key on `playerId`, which *is*
   * the roster userId, so this one record serves all of them.
   *
   * `username` is the real handle from the users collection — roster.userName is
   * the display name and cannot be used to build profile links.
   */
  const playersById: PlayersById = Object.fromEntries(
    match.roster.map((r: any) => [
      r.userId,
      {
        name: r.userName,
        username: r.username ?? '',
        profilePicUrl: r.profilePicUrl ?? null,
      },
    ])
  );
  const isCreator = !!user && match.creatorId === user.id;
  const showEndedLayout = match.status === 'ended' && !endInProgress;
  const pendingInvites = match.pendingInvites ?? [];
  // Matches predating the gameType field resolve to Least Count; 'other' games
  // carry a free-text label and have no rules page to link to.
  const gameName = gameDisplayName(match.gameType, match.gameLabel);
  const rulesPath = rulesPathFor(match.gameType, match.gameLabel);
  // The score calculator encodes Least Count's rules, so it must not appear on
  // a match of some other game.
  const isLeastCount = toGameType(match.gameType) === 'least-count';
  const isShowdown = isLeastShowdown(match.gameType, match.gameLabel);
  const isOnline = isOnlinePlay(match);
  const liveGameKey = liveGameKeyFor(match.gameType, match.gameLabel);
  const hostMode = hostRequested && isOnline;
  const expandedLayout = fullscreen.active;
  // The scorer alone is not a match. Rounds are rejected below two active
  // players, so surface why rather than letting the form 409.
  const activePlayers = match.roster.filter((r: any) => r.status === 'active');
  const canScoreRound = activePlayers.length >= 2;
  const canEnterRounds = isCreator && match.status === 'active' && !isOnline;
  const tabs = [
    { id: LIVE_TAB, label: match.status === 'ended' ? 'Results' : 'Live' },
    { id: 'scoreboard', label: 'Scoreboard' },
    { id: 'rounds', label: 'Rounds' },
    { id: 'roster', label: 'Roster' },
  ];
  const roundForm = (
    <RoundForm
      matchId={matchId}
      round={match.roundsPlayed + 1}
      players={activePlayers}
      onSubmit={handleRoundSubmit}
      showCalculator={isLeastCount}
      showWrongShow={isShowdown}
      compact
    />
  );
  const scoringEntry = canEnterRounds ? (
    canScoreRound ? roundForm : <WaitingForPlayers pendingInviteCount={pendingInvites.length} />
  ) : null;
  const roundEntry = isShowdown ? (
    <ShowdownPanel
      rounds={rounds}
      players={match.roster}
      playersById={playersById}
      roundsPlayed={match.roundsPlayed}
      form={scoringEntry}
    />
  ) : (
    scoringEntry
  );

  const handleHostModeToggle = () => {
    if (hostMode) {
      setHostModeParam(false);
      if (fullscreen.active) void fullscreen.toggle();
      return;
    }
    setHostModeParam(true);
    if (fullscreen.supported && !fullscreen.active) void fullscreen.toggle();
  };

  const setHostModeParam = (enabled: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (enabled) params.set(HOST_VIEW_PARAM, HOST_VIEW_VALUE);
    else params.delete(HOST_VIEW_PARAM);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  if (hostMode) {
    return (
      <>
        <HostMatchLayout
          matchId={matchId}
          title={match.name}
          hostId={match.creatorId}
          viewerId={user?.id ?? null}
          roster={match.roster}
          playersById={playersById}
          roundsPlayed={match.roundsPlayed}
          deckCount={deckCountOf(match)}
          gameKey={liveGameKey}
          gameName={gameName}
          matchActive={match.status === 'active'}
          pendingInviteCount={pendingInvites.length}
          onRoundScored={handleOnlineRoundScored}
          onExit={handleHostModeToggle}
          entries={state?.leaderboard ?? []}
          rounds={rounds}
          rankPreference={match.rankPreference}
          tiebreakers={match.tiebreakers}
          ended={showEndedLayout}
          forecast={match.targetRounds ? forecast ?? null : null}
          showdownPanel={roundEntry}
          showMoveQuality={isOnline && isShowdown}
        />
        <Confetti active={celebrating} delayMs={CONFETTI_AFTER_CEREMONY_MS} />
        <MatchSpotlights
          matchId={matchId}
          currentUserId={user?.id}
          playersById={playersById}
          rounds={rounds}
          roster={match.roster}
          rankPreference={match.rankPreference}
          tiebreakers={match.tiebreakers}
          matchEnded={match.status === 'ended'}
        />
      </>
    );
  }

  return (
    <div
      className={`min-h-screen bg-gray-50 dark:bg-gray-900 px-4 ${
        expandedLayout ? 'py-4 sm:px-6' : 'py-8'
      }`}
    >
      <div className={expandedLayout ? 'max-w-none' : 'max-w-7xl mx-auto'}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-2">
          <h1 className="flex items-center gap-2 font-bold text-gray-900 dark:text-white text-2xl sm:text-3xl">
            {match.name}
            {showsSpectatorsSeeHandsBadge(match) && (
              <span
                role="img"
                title={SPECTATORS_SEE_HANDS_LABEL}
                aria-label={SPECTATORS_SEE_HANDS_LABEL}
                className="inline-flex shrink-0 text-gray-500 dark:text-gray-400"
              >
                <Eye className="h-5 w-5" aria-hidden />
              </span>
            )}
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            {isOnline && tab === LIVE_TAB && (
              <button
                type="button"
                onClick={handleHostModeToggle}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg font-medium text-sm sm:text-base transition shrink-0 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200"
              >
                <MonitorUp className="w-4 h-4" aria-hidden />
                Host mode
              </button>
            )}
            {match.status === 'ended' && match.roundsPlayed > 0 && (
              <MatchRecapButton matchId={matchId} matchName={match.name} />
            )}
            {fullscreen.supported && (
              <button
                type="button"
                onClick={fullscreen.toggle}
                aria-label={fullscreen.active ? 'Exit full screen' : 'Enter full screen'}
                title={fullscreen.active ? 'Exit full screen' : 'Full screen'}
                className="hidden sm:inline-flex p-2 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg transition shrink-0"
              >
                {fullscreen.active ? (
                  <Minimize className="w-5 h-5" />
                ) : (
                  <Maximize className="w-5 h-5" />
                )}
              </button>
            )}
            {isCreator && (
              <ShareMatchButton
                matchId={matchId}
                canForceAdd={match.status === 'active'}
              />
            )}
            {isCreator && (
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                aria-label="Match settings"
                className="p-2 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg transition shrink-0"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
            {isCreator && match.status === 'active' && (
              <button
                onClick={() => setConfirmingEnd(true)}
                disabled={endMatchMutation.isPending}
                className="px-3 sm:px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium text-sm sm:text-base transition disabled:opacity-50 shrink-0"
              >
                {endMatchMutation.isPending ? 'Ending...' : 'End Match'}
              </button>
            )}
            {isCreator && match.status === 'ended' && (
              <button
                onClick={() => setConfirmingResume(true)}
                disabled={resumeMatchMutation.isPending}
                className="px-3 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm sm:text-base transition disabled:opacity-50 shrink-0"
              >
                {resumeMatchMutation.isPending ? 'Resuming...' : 'Resume Match'}
              </button>
            )}
          </div>
        </div>
        <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mb-6">
          {gameName} • Round {match.roundsPlayed} • {match.roster.length} players
          {pendingInvites.length > 0 && ` • ${pendingInvites.length} invited`} •{' '}
          {match.status}
          {rulesPath && (
            <>
              {' • '}
              <Link
                href={rulesPath}
                target="_blank"
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                Rules
              </Link>
            </>
          )}
        </p>

        <OfflineRoundsBanner pendingCount={outbox.pendingCount} syncing={outbox.syncing} />

        {isCreator && (
          <div className="mb-6">
            <JoinRequestsPanel matchId={matchId} isCreator={isCreator} />
          </div>
        )}

        <div className="mb-6 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex gap-2 border-b border-gray-200 dark:border-gray-700 min-w-min">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3 sm:px-4 py-2 font-medium text-sm sm:text-base transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-600 dark:border-blue-400'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {tab === LIVE_TAB && state && isOnline && (
            <div className="space-y-6">
              <LiveGameTable
                gameKey={liveGameKey}
                matchId={matchId}
                hostId={match.creatorId}
                viewerId={user?.id ?? null}
                roster={match.roster}
                playersById={playersById}
                roundsPlayed={match.roundsPlayed}
                deckCount={deckCountOf(match)}
                matchActive={match.status === 'active'}
                pendingInviteCount={pendingInvites.length}
                onRoundScored={handleOnlineRoundScored}
                gameName={gameName}
              />
              <LeaderboardSection
                key={matchId}
                matchId={matchId}
                entries={state.leaderboard}
                rounds={rounds}
                players={match.roster}
                playersById={playersById}
                rankPreference={match.rankPreference}
                tiebreakers={match.tiebreakers}
                ended={showEndedLayout}
                forecast={match.targetRounds ? forecast : null}
                roundEntry={roundEntry}
                fullscreen={expandedLayout}
                besideTable
                showMoveQuality={isOnline && isShowdown}
              />
            </div>
          )}
          {tab === LIVE_TAB && state && !isOnline && (
            <LeaderboardSection
              key={matchId}
              matchId={matchId}
              entries={state.leaderboard}
              rounds={rounds}
              players={match.roster}
              playersById={playersById}
              rankPreference={match.rankPreference}
              tiebreakers={match.tiebreakers}
              ended={showEndedLayout}
              forecast={match.targetRounds ? forecast : null}
              roundEntry={roundEntry}
              canAddRound={canEnterRounds && canScoreRound}
              fullscreen={fullscreen.active}
            />
          )}
          {tab === 'scoreboard' && (
            <Scoreboard
              rounds={rounds}
              players={match.roster}
              playersById={playersById}
              leaderboard={state?.leaderboard}
              rankPreference={match.rankPreference}
              showdown={isShowdown}
            />
          )}
          {tab === 'rounds' && (
            <SubmittedRounds
              rounds={rounds}
              playerNames={playerNames}
              playersById={playersById}
              isCreator={isCreator}
              onEdit={setEditingRound}
            />
          )}
          {tab === 'roster' && (
            <RosterPanel
              matchId={matchId}
              roster={match.roster}
              pendingInvites={pendingInvites}
              isCreator={isCreator}
              canForceAdd={isCreator && match.status === 'active'}
              onChange={handleRosterChange}
            />
          )}
        </div>
      </div>

      <Confetti active={celebrating} delayMs={CONFETTI_AFTER_CEREMONY_MS} />
      <MatchSpotlights
        matchId={matchId}
        currentUserId={user?.id}
        playersById={playersById}
        rounds={rounds}
        roster={match.roster}
        rankPreference={match.rankPreference}
        tiebreakers={match.tiebreakers}
        matchEnded={match.status === 'ended'}
      />

      <ConfirmDialog
        open={confirmingEnd}
        title="End this match?"
        message="No more rounds can be added afterward."
        confirmLabel="End Match"
        destructive
        onConfirm={handleEndMatch}
        onCancel={() => setConfirmingEnd(false)}
      />

      {showSettings && (
        <MatchSettingsModal
          matchId={matchId}
          match={match}
          isCreator={isCreator}
          onClose={() => setShowSettings(false)}
        />
      )}

      <ConfirmDialog
        open={confirmingResume}
        title="Resume this match?"
        message="The match reopens for new rounds and its result is removed from ratings until it is ended again."
        confirmLabel={resumeMatchMutation.isPending ? 'Resuming...' : 'Resume Match'}
        busy={resumeMatchMutation.isPending}
        onConfirm={handleResumeMatch}
        onCancel={() => setConfirmingResume(false)}
      />

      {editingRound !== null && (() => {
        const roundData = rounds.find((r) => r.round === editingRound);
        if (!roundData) return null;
        const scoredPlayerIds = new Set(roundData.scores.map((s) => s.playerId));
        const droppedOutAtThisRound = match.roster.filter(
          (r: any) => r.status === 'dnf' && r.dnfAfterRound === editingRound - 1
        );
        const roundPlayers = match.roster.filter(
          (r: any) => scoredPlayerIds.has(r.userId) || droppedOutAtThisRound.includes(r)
        );
        return (
          <EditRoundModal
            matchId={matchId}
            round={editingRound}
            players={roundPlayers}
            existingScores={roundData.scores}
            initialDnfPlayerIds={droppedOutAtThisRound.map((r: any) => r.userId)}
            canUndoDnf={editingRound === match.roundsPlayed}
            onClose={() => setEditingRound(null)}
            onSave={(scores, dnfPlayerIds) => handleRoundEdit(editingRound, scores, dnfPlayerIds)}
          />
        );
      })()}
    </div>
  );
}
