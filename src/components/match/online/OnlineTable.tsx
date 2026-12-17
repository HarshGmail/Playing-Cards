'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Eye, Trophy } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import WaitingForPlayers from '@/components/match/WaitingForPlayers';
import { addedHandCards, mergeHandOrder } from '@/lib/cards/handOrder';
import {
  CARDS_PER_DECK,
  showdownHandTotal,
  sortShowdownHand,
  type ShowdownCardCode,
} from '@/lib/cards/showdownCards';
import {
  classifyDiscard,
  closedDrawAvailable,
  dealOrderFor,
  discardMatchesOpenCard,
  firstSeatForRound,
  type PickSource,
} from '@/lib/domain/onlineShowdown';
import {
  describeTableEvent,
  type TableEventCopy,
  type TableEventTone,
} from '@/lib/domain/onlineShowdownCopy';
import { commentaryTableFor } from '@/lib/domain/spectatorCommentary';
import { WRONG_SHOW_PENALTY } from '@/lib/domain/showdownStats';
import type { LiveTableProps } from '@/lib/live/tableProps';
import {
  useOnlineActionMutation,
  useOnlineGameQuery,
  type OnlineShowdownAction,
} from '@/lib/queries/onlineShowdown';
import { useUIStore } from '@/lib/store/uiStore';
import type { RosterEntry } from '@/types';
import DemoCoach from '@/components/match/live/DemoCoach';
import DemoOffer from '@/components/match/live/DemoOffer';
import { CardBack } from './PlayingCard';
import DrawnCardReveal from './DrawnCardReveal';
import MyHandArea from './MyHandArea';
import OpponentSeat from './OpponentSeat';
import RevealPanel, { DealButton } from './RevealPanel';
import ShuffleDealOverlay from './ShuffleDealOverlay';
import SpectatorTable from './SpectatorTable';
import TableCenter from './TableCenter';
import { handOrderStorageKey, readStoredHandOrder, writeStoredHandOrder } from './handOrderStorage';

const TOAST_VISIBLE_MS = 3600;
const DRAWN_HIGHLIGHT_MS = 1500;
const MAX_CARDS_PER_PUT_DOWN = 3;
const SEAT_KEY_SEPARATOR = ',';
const ROUND_LABEL_CLASSES = 'text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';
const HOST_SEAT_ROW_CLASSES = 'mb-2 flex flex-wrap justify-center gap-x-3 gap-y-2';
const TABLE_SEAT_ROW_CLASSES = 'mb-3 flex flex-wrap justify-center gap-x-1 gap-y-3 lg:mb-6 lg:gap-x-16';

const TOAST_TONE_CLASSES: Record<TableEventTone, string> = {
  info: 'bg-gray-900/90 text-white dark:bg-white/95 dark:text-gray-900',
  skip: 'bg-sky-600 text-white',
  'pick-two': 'bg-red-600 text-white',
  show: 'bg-amber-500 text-amber-950',
};

interface ShownToast extends TableEventCopy {
  key: number;
}

function opponentsAround(seats: string[], viewerId: string | null): string[] {
  const mine = viewerId ? seats.indexOf(viewerId) : -1;
  if (mine === -1) return seats;
  return [...seats.slice(mine + 1), ...seats.slice(0, mine)];
}

function activeSeatsOf(roster: RosterEntry[]): RosterEntry[] {
  return roster.filter((entry) => entry.status === 'active').sort((a, b) => a.order - b.order);
}

export function decksLabel(deckCount: number): string {
  return `${deckCount} deck${deckCount === 1 ? '' : 's'} · ${deckCount * CARDS_PER_DECK} cards`;
}

function initialHandOrder(
  storageKey: string | null,
  hand: ShowdownCardCode[] | null
): ShowdownCardCode[] {
  const saved = storageKey ? readStoredHandOrder(storageKey) : null;
  return saved ?? sortShowdownHand(hand ?? []);
}

function withCardToggled(selected: ShowdownCardCode[], card: ShowdownCardCode): ShowdownCardCode[] {
  if (selected.includes(card)) return selected.filter((chosen) => chosen !== card);
  if (selected.length >= MAX_CARDS_PER_PUT_DOWN) return [card];
  return [...selected, card];
}

interface DealControlProps {
  matchActive: boolean;
  enoughPlayers: boolean;
  isHost: boolean;
  pendingInviteCount: number;
  nextRound: number;
  deckCount: number;
  firstPlayerName: string | null;
  hostName: string;
  busy: boolean;
  onDeal: () => void;
  offerDemo: boolean;
  gameName: string;
  onStartDemo: () => void;
  onSkipDemo: () => void;
}

function DealControl({
  matchActive,
  enoughPlayers,
  isHost,
  pendingInviteCount,
  nextRound,
  deckCount,
  firstPlayerName,
  hostName,
  busy,
  onDeal,
  offerDemo,
  gameName,
  onStartDemo,
  onSkipDemo,
}: DealControlProps) {
  if (!matchActive) {
    return (
      <p className="text-center text-sm text-gray-600 dark:text-gray-400">This match has ended.</p>
    );
  }
  if (!enoughPlayers) return <WaitingForPlayers pendingInviteCount={pendingInviteCount} />;
  if (!isHost) {
    return (
      <p className="text-center text-sm text-gray-600 dark:text-gray-400">
        Waiting for {hostName} to deal round {nextRound}.
      </p>
    );
  }
  if (offerDemo) {
    return (
      <DemoOffer gameName={gameName} busy={busy} onStart={onStartDemo} onSkip={onSkipDemo} />
    );
  }
  return (
    <div className="space-y-1.5">
      <DealButton label={`Shuffle & deal round ${nextRound}`} busy={busy} onDeal={onDeal} />
      <p className="text-center text-xs text-gray-500 dark:text-gray-400">
        {decksLabel(deckCount)} · {firstPlayerName} plays first
      </p>
    </div>
  );
}

export default function OnlineTable({
  matchId,
  hostId,
  viewerId,
  roster,
  playersById,
  roundsPlayed,
  deckCount,
  matchActive,
  pendingInviteCount,
  onRoundScored,
  gameName,
  hostMode = false,
}: LiveTableProps) {
  const { data: game } = useOnlineGameQuery(matchId, matchActive);
  const tableAction = useOnlineActionMutation(matchId);
  const { addToast } = useUIStore();
  const [leftDemo, setLeftDemo] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const seatElements = useRef(new Map<string, HTMLElement>());
  const tableCenterRef = useRef<HTMLDivElement>(null);
  const lastDealSeen = useRef<number | null>(null);
  const lastEventSeen = useRef<number | null | undefined>(undefined);
  const handSnapshot = useRef<{ dealNumber: number | null; hand: ShowdownCardCode[] } | null>(null);
  const pendingPick = useRef<PickSource | null>(null);

  const [selected, setSelected] = useState<ShowdownCardCode[]>([]);
  const [staged, setStaged] = useState<ShowdownCardCode[] | null>(null);
  const [confirmingShow, setConfirmingShow] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [animatingDeal, setAnimatingDeal] = useState<number | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [toast, setToast] = useState<ShownToast | null>(null);
  const [drawnReveal, setDrawnReveal] = useState<{ id: number; cards: ShowdownCardCode[] } | null>(
    null
  );
  const [highlightedCards, setHighlightedCards] = useState<ShowdownCardCode[]>([]);
  const [handOrderState, setHandOrderState] = useState<{
    key: string | null;
    order: ShowdownCardCode[];
  }>({ key: null, order: [] });

  const table = game?.table ?? null;
  const phase = game?.phase ?? 'idle';
  const version = game?.version ?? 0;
  const busy = tableAction.isPending;
  const locked = busy || !matchActive;
  const isHost = viewerId === hostId;
  const myHand = table?.myHand ?? null;
  const isSeated = myHand !== null;
  const actsAsSpectator = hostMode || !isSeated;
  const seatedViewerId = actsAsSpectator ? null : viewerId;
  const myTurn = !actsAsSpectator && phase === 'playing' && !!viewerId && table?.turnPlayerId === viewerId;
  const isParticipant = isHost || roster.some((entry) => entry.userId === viewerId);
  const demoRound = game?.demo.round ?? false;
  const coachCard = leftDemo ? null : (game?.demo.coach ?? null);
  const offerDemo = !!game?.demo.offered && roundsPlayed === 0 && isHost && matchActive;
  const nameOf = useCallback(
    (playerId: string) => playersById[playerId]?.name ?? 'Player',
    [playersById]
  );

  const dealNumber = table?.dealNumber ?? null;
  const moveCount = table?.moveCount ?? 0;
  const viewerIsSeated = roster.some((entry) => entry.userId === viewerId);
  const commentaryTable = hostMode
    ? null
    : commentaryTableFor(
        { spectatorsSeeHands: game?.spectatorsSeeHands ?? false, table },
        viewerIsSeated
      );

  const handOrderKey = dealNumber === null ? null : handOrderStorageKey(matchId, dealNumber);
  if (handOrderState.key !== handOrderKey) {
    setHandOrderState({ key: handOrderKey, order: initialHandOrder(handOrderKey, myHand) });
  }
  const handOrder = handOrderState.key === handOrderKey ? handOrderState.order : [];

  const applyHandOrder = (order: ShowdownCardCode[]) => {
    setHandOrderState({ key: handOrderKey, order });
    if (handOrderKey) writeStoredHandOrder(handOrderKey, order);
  };

  useEffect(() => {
    if (dealNumber === null) return;
    const seen = lastDealSeen.current;
    lastDealSeen.current = dealNumber;
    const isFreshDeal = seen === null ? moveCount === 0 && phase === 'playing' : dealNumber > seen;
    if (!isFreshDeal) return;
    setAnimatingDeal(dealNumber);
    setSelected([]);
    setStaged(null);
    setDrawnReveal(null);
    setHighlightedCards([]);
    setLeftDemo(false);
    pendingPick.current = null;
  }, [dealNumber, moveCount, phase]);

  useEffect(() => {
    const previous = handSnapshot.current;
    handSnapshot.current = { dealNumber, hand: myHand ?? [] };
    if (!previous || previous.dealNumber !== dealNumber || !myHand || actsAsSpectator) return;
    const newCards = addedHandCards(previous.hand, myHand);
    if (newCards.length === 0) return;
    const drewOpenCard = pendingPick.current === 'open';
    pendingPick.current = null;
    if (drewOpenCard) return;
    setDrawnReveal((current) => ({
      id: (current?.id ?? 0) + 1,
      cards: [...(current?.cards ?? []), ...newCards],
    }));
  }, [myHand, dealNumber, actsAsSpectator]);

  useEffect(() => {
    if (highlightedCards.length === 0) return;
    const timer = window.setTimeout(() => setHighlightedCards([]), DRAWN_HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlightedCards]);

  const handleDrawnCardsLanded = useCallback((cards: ShowdownCardCode[]) => {
    setDrawnReveal(null);
    setHighlightedCards(cards);
  }, []);

  const lastEvent = table?.lastEvent ?? null;
  const lastEventSeq = lastEvent?.seq ?? null;
  useEffect(() => {
    const previous = lastEventSeen.current;
    lastEventSeen.current = lastEventSeq;
    if (
      previous === undefined ||
      !lastEvent ||
      lastEventSeq === previous ||
      lastEvent.kind === 'show'
    )
      return;
    setToast({ ...describeTableEvent(lastEvent, seatedViewerId, nameOf), key: lastEvent.seq });
  }, [lastEventSeq, lastEvent, seatedViewerId, nameOf]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const scoredDeal = phase === 'revealed' && game?.roundRecorded ? dealNumber : null;
  useEffect(() => {
    if (scoredDeal !== null) onRoundScored();
  }, [scoredDeal, onRoundScored]);

  const revealedDeal = phase === 'revealed' ? dealNumber : null;
  useEffect(() => {
    setRevealOpen(revealedDeal !== null);
  }, [revealedDeal]);

  useEffect(() => {
    if (!myTurn) setStaged(null);
  }, [myTurn]);

  const finishDealAnimation = useCallback(() => setAnimatingDeal(null), []);

  const targetFor = useCallback(
    (playerId: string) =>
      playerId === viewerId && !actsAsSpectator
        ? handRef.current
        : (seatElements.current.get(playerId) ?? null),
    [viewerId, actsAsSpectator]
  );

  const seatRefFor = useCallback(
    (playerId: string) => (element: HTMLElement | null) => {
      if (element) seatElements.current.set(playerId, element);
      else seatElements.current.delete(playerId);
    },
    []
  );

  const seatElementFor = useCallback(
    (playerId: string) => seatElements.current.get(playerId) ?? null,
    []
  );

  const seatIdsKey = table?.seats.map((seat) => seat.playerId).join(SEAT_KEY_SEPARATOR) ?? '';
  const firstPlayerId = table?.firstPlayerId ?? null;
  const dealOrder = useMemo(() => {
    const seatIds = seatIdsKey ? seatIdsKey.split(SEAT_KEY_SEPARATOR) : [];
    if (!firstPlayerId) return seatIds;
    return dealOrderFor(seatIds, seatIds.indexOf(firstPlayerId));
  }, [seatIdsKey, firstPlayerId]);

  const runAction = (action: OnlineShowdownAction, onSuccess?: () => void) => {
    tableAction.mutate(action, {
      onSuccess,
      onError: (err) => {
        pendingPick.current = null;
        setStaged(null);
        addToast({ type: 'error', message: err.message || 'That move did not go through.' });
      },
    });
  };

  const liveSelected = myHand ? selected.filter((card) => myHand.includes(card)) : [];
  const discard = classifyDiscard(liveSelected);
  const matchesOpenCard = !!discard && !!table && discardMatchesOpenCard(discard, table.openCard);
  const stagedDiscard = staged ? classifyDiscard(staged) : null;
  const stagedMatchesOpenCard =
    !!stagedDiscard && !!table && discardMatchesOpenCard(stagedDiscard, table.openCard);
  const canDrawClosed = !!table && closedDrawAvailable(table.closedCount, table.openPileCount);
  const canPickSomething = !!table && (table.canPickOpen || canDrawClosed);
  const handTotal = myHand && table ? showdownHandTotal(myHand, table.jokerRank) : 0;
  const revealingCards = drawnReveal?.cards ?? [];
  const orderedHand = myHand ? mergeHandOrder(handOrder, myHand) : [];
  const visibleHand =
    animatingDeal !== null || !myHand
      ? []
      : orderedHand.filter((card) => !staged?.includes(card) && !revealingCards.includes(card));

  const submitPutDown = (cards: ShowdownCardCode[], pick: PickSource | null) => {
    pendingPick.current = pick;
    runAction({ action: 'put-down', version, discard: cards, pick }, () => {
      setStaged(null);
      setSelected([]);
    });
  };

  const handlePutDown = () => {
    if (!discard) return;
    if (!canPickSomething) {
      submitPutDown(discard.cards, null);
      return;
    }
    setStaged(discard.cards);
    setSelected([]);
  };

  const handlePick = (pick: PickSource) => {
    if (staged) submitPutDown(staged, pick);
  };

  const handleEndTurn = () => {
    if (staged) submitPutDown(staged, null);
  };

  const handleShow = () => {
    setConfirmingShow(false);
    runAction({ action: 'show', version });
  };

  const handleDeal = () => runAction({ action: 'deal', version });

  const handleStartDemo = () => runAction({ action: 'start-demo', version });

  const handleSkipDemo = () => runAction({ action: 'skip-demo', version });

  const handleAdvanceCoach = (stepId: string) =>
    runAction({ action: 'dismiss-coach', version, stepId });

  const handleCancel = () => {
    setConfirmingCancel(false);
    runAction({ action: demoRound ? 'end-demo' : 'cancel', version });
  };

  const activeSeats = activeSeatsOf(roster);
  const nextRound = roundsPlayed + 1;
  const enoughPlayers = activeSeats.length >= 2;
  const nextFirstPlayer = enoughPlayers
    ? activeSeats[firstSeatForRound(nextRound, activeSeats.length)]
    : null;

  const dealControl = (
    <DealControl
      matchActive={matchActive}
      enoughPlayers={enoughPlayers}
      isHost={isHost}
      pendingInviteCount={pendingInviteCount}
      nextRound={nextRound}
      deckCount={deckCount}
      firstPlayerName={nextFirstPlayer?.userName ?? null}
      hostName={nameOf(hostId)}
      busy={busy}
      onDeal={handleDeal}
      offerDemo={offerDemo}
      gameName={gameName}
      onStartDemo={handleStartDemo}
      onSkipDemo={handleSkipDemo}
    />
  );

  const turnName = table?.turnPlayerId ? nameOf(table.turnPlayerId) : null;
  const showRoundResultButton = phase === 'revealed' && !revealOpen;
  const showCancelRoundButton = phase === 'playing' && isHost;
  const showHeaderRow = !hostMode || showRoundResultButton || showCancelRoundButton;

  const toastLine = (
    <div className="mb-2 flex min-h-[2.25rem] items-center justify-center">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.key}
            role="status"
            className={`w-full max-w-md rounded-xl px-3 py-2 text-center text-xs font-semibold shadow-lg sm:text-sm ${TOAST_TONE_CLASSES[toast.tone]}`}
            initial={{ y: -6, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -6, opacity: 0 }}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <section
        ref={rootRef}
        aria-label="Card table"
        className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-4"
      >
        {showHeaderRow && (
          <div
            className={`${hostMode ? 'mb-2' : 'mb-3'} flex flex-wrap items-center justify-between gap-2`}
          >
            {!hostMode && (
              <div className={ROUND_LABEL_CLASSES}>
                {table
                  ? `${demoRound ? 'Demo · ' : ''}Round ${table.round} · Lap ${table.lap} · ${decksLabel(table.decks)}`
                  : 'Online table'}
              </div>
            )}
            <div className="flex items-center gap-2">
              {!hostMode && phase === 'playing' && turnName && (
                <motion.span
                  key={table?.turnPlayerId}
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    myTurn
                      ? 'bg-amber-400 text-amber-950'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
                  }`}
                >
                  {myTurn ? 'Your turn' : `${turnName}'s turn`}
                </motion.span>
              )}
              {showRoundResultButton && (
                <button
                  type="button"
                  onClick={() => setRevealOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden />
                  Round result
                </button>
              )}
              {showCancelRoundButton && (
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(true)}
                  disabled={busy}
                  className="text-xs font-semibold text-gray-500 hover:text-red-600 dark:text-gray-400"
                >
                  {demoRound ? 'End demo' : 'Cancel round'}
                </button>
              )}
            </div>
          </div>
        )}

        {commentaryTable ? (
          <SpectatorTable
            matchId={matchId}
            table={commentaryTable}
            playersById={playersById}
            statusLine={toastLine}
            deckRef={deckRef}
            seatRefFor={seatRefFor}
            seatElementFor={seatElementFor}
          />
        ) : table ? (
          <>
            {coachCard && (
              <DemoCoach
                card={coachCard}
                busy={busy}
                canAdvance={isParticipant}
                canLeave={!isHost}
                onAdvance={handleAdvanceCoach}
                onLeave={() => setLeftDemo(true)}
              />
            )}
            <div className={hostMode ? HOST_SEAT_ROW_CLASSES : TABLE_SEAT_ROW_CLASSES}>
              {opponentsAround(
                table.seats.map((seat) => seat.playerId),
                seatedViewerId
              ).map((playerId) => (
                <OpponentSeat
                  key={playerId}
                  name={nameOf(playerId)}
                  profilePicUrl={playersById[playerId]?.profilePicUrl ?? null}
                  cardCount={table.seats.find((seat) => seat.playerId === playerId)?.cardCount ?? 0}
                  isTurn={table.turnPlayerId === playerId}
                  isFirst={table.firstPlayerId === playerId}
                  seatRef={seatRefFor(playerId)}
                  compact={hostMode}
                />
              ))}
            </div>

            {toastLine}

            <div ref={tableCenterRef}>
              <TableCenter
                jokerCard={table.jokerCard}
                jokerRank={table.jokerRank}
                topSet={table.topSet}
                openPileCount={table.openPileCount}
                closedCount={table.closedCount}
                canPickOpen={table.canPickOpen}
                offerOpen={!!staged && table.canPickOpen}
                offerClosed={!!staged && canDrawClosed}
                busy={locked}
                onPickOpen={() => handlePick('open')}
                onPickClosed={() => handlePick('closed')}
                deckRef={deckRef}
                compact={hostMode}
              />
            </div>

            {!actsAsSpectator ? (
              <MyHandArea
                hand={visibleHand}
                handTotal={handTotal}
                selected={liveSelected}
                highlighted={highlightedCards}
                staged={staged}
                discard={discard}
                matchesOpenCard={matchesOpenCard}
                stagedMatchesOpenCard={stagedMatchesOpenCard}
                canPickSomething={canPickSomething}
                jokerRank={table.jokerRank}
                openCard={table.openCard}
                myTurn={myTurn}
                canShow={table.canShow && !staged && matchActive}
                canPickOpen={table.canPickOpen}
                canDrawClosed={canDrawClosed}
                busy={locked || animatingDeal !== null}
                onToggle={(card) => setSelected((current) => withCardToggled(current, card))}
                onReorder={(visibleOrder) =>
                  applyHandOrder(mergeHandOrder(visibleOrder, myHand ?? []))
                }
                onSort={() => applyHandOrder(sortShowdownHand(myHand ?? []))}
                onPutDown={handlePutDown}
                onEndTurn={handleEndTurn}
                onPickOpen={() => handlePick('open')}
                onPickClosed={() => handlePick('closed')}
                onUndo={() => setStaged(null)}
                onShow={() => setConfirmingShow(true)}
                handRef={handRef}
              />
            ) : (
              <p className="mt-4 flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Eye className="h-4 w-4" aria-hidden />
                {hostMode ? 'Host mode: hands are hidden' : 'You are watching this table.'}
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-gradient-to-b from-emerald-600 to-emerald-800 px-4 py-10 text-center text-emerald-50 dark:from-emerald-800 dark:to-emerald-950">
            <div className="relative h-[4.5rem] w-[3.25rem]">
              <CardBack size="md" className="absolute left-0 top-0 -rotate-6" />
              <CardBack size="md" className="absolute left-0 top-0 rotate-6" />
            </div>
            <p className="text-sm font-medium">
              Cards are shuffled on the server when the host deals.
            </p>
          </div>
        )}

        {phase !== 'playing' && <div className="mt-4">{dealControl}</div>}

        {animatingDeal !== null && table && (
          <ShuffleDealOverlay
            key={animatingDeal}
            containerRef={rootRef}
            originRef={deckRef}
            targetFor={targetFor}
            dealOrder={dealOrder}
            onDone={finishDealAnimation}
          />
        )}

        {drawnReveal && table && !actsAsSpectator && (
          <DrawnCardReveal
            key={drawnReveal.id}
            cards={drawnReveal.cards}
            jokerRank={table.jokerRank}
            containerRef={rootRef}
            originRef={tableCenterRef}
            targetRef={handRef}
            onLanded={handleDrawnCardsLanded}
          />
        )}

        <AnimatePresence>
          {revealOpen && table?.reveal && (
            <RevealPanel
              key={table.dealNumber}
              reveal={table.reveal}
              seats={table.seats.map((seat) => seat.playerId)}
              jokerRank={table.jokerRank}
              round={table.round}
              playersById={playersById}
              viewerId={viewerId}
              dealControl={dealControl}
              onClose={() => setRevealOpen(false)}
            />
          )}
        </AnimatePresence>

        <ConfirmDialog
          open={confirmingShow}
          title="Call Show?"
          message={`Your hand totals ${handTotal}. If anyone has the same or lower, you score ${handTotal + WRONG_SHOW_PENALTY}.`}
          confirmLabel="Show"
          busy={busy}
          onConfirm={handleShow}
          onCancel={() => setConfirmingShow(false)}
        />
        <ConfirmDialog
          open={confirmingCancel}
          title={demoRound ? 'End the demo for everyone?' : 'Cancel this round?'}
          message={
            demoRound
              ? 'The demo round ends and nothing from it is recorded. You can start the first real deal straight away.'
              : "Everyone's cards go back and nothing is scored. You can deal again straight away."
          }
          confirmLabel={demoRound ? 'End demo' : 'Cancel round'}
          cancelLabel="Keep playing"
          destructive
          busy={busy}
          onConfirm={handleCancel}
          onCancel={() => setConfirmingCancel(false)}
        />
      </section>
    </MotionConfig>
  );
}
