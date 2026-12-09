'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Eye, Trophy } from 'lucide-react';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import WaitingForPlayers from '@/components/match/WaitingForPlayers';
import DemoCoach from '@/components/match/live/DemoCoach';
import DemoOffer from '@/components/match/live/DemoOffer';
import DrawnCardReveal from '@/components/match/online/DrawnCardReveal';
import { DealButton } from '@/components/match/online/RevealPanel';
import OpponentSeat from '@/components/match/online/OpponentSeat';
import PlayingCard, { CardBack } from '@/components/match/online/PlayingCard';
import ShuffleDealOverlay from '@/components/match/online/ShuffleDealOverlay';
import {
  handOrderStorageKey,
  readStoredHandOrder,
  writeStoredHandOrder,
} from '@/components/match/online/handOrderStorage';
import { handPoints, HAND_SIZE, PURE_RUN_SIZE } from '@/lib/cards/card';
import { addedHandCards, mergeHandOrder } from '@/lib/cards/handOrder';
import {
  parseShowdownCard,
  sortShowdownHand,
  type ShowdownCardCode,
} from '@/lib/cards/showdownCards';
import { dealOrderFor, firstSeatForRound } from '@/lib/domain/onlineShowdown';
import type { LeastCountMove } from '@/lib/live/leastCount/moves';
import { cardOf, isPureRunCodes } from '@/lib/live/leastCount/rules';
import type { DrawSource, LeastCountTableView, TurnStage } from '@/lib/live/leastCount/table';
import type { LiveTableProps } from '@/lib/live/tableProps';
import type { LiveActionInput } from '@/lib/schemas/live';
import { useLiveActionMutation, useLiveGameQuery } from '@/lib/queries/liveGame';
import { useUIStore } from '@/lib/store/uiStore';
import type { RosterEntry } from '@/types';
import LeastCountHandArea from './LeastCountHandArea';
import LeastCountPiles from './LeastCountPiles';
import LeastCountRevealPanel from './LeastCountRevealPanel';
import { describeLeastCountEvent } from './leastCountCopy';

const TOAST_VISIBLE_MS = 3600;
const DECK_LABEL = '2 decks · 104 cards';
const SEAT_KEY_SEPARATOR = ',';
const HOST_SEAT_ROW_CLASSES = 'mb-2 flex flex-wrap justify-center gap-x-3 gap-y-2';
const TABLE_SEAT_ROW_CLASSES =
  'mb-3 flex flex-wrap justify-center gap-x-1 gap-y-3 lg:mb-6 lg:gap-x-16';
const ROUND_LABEL_CLASSES =
  'text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400';
const DRAW_HINT = 'Take the open card, or draw the top card of the deck.';
const LAY_HINT = 'Four in a row of one suit: lay them down, then discard one card.';
const DISCARD_HINT = 'Tap the card to discard. It ends your turn.';
const MUST_LAY_HINT =
  'You hold a sequence: tap four cards in a row of one suit and lay them first.';
const SELECT_TO_LAY_HINT =
  'Tap four cards in a row of one suit to lay them, or one card to discard.';
const SELECT_TO_DISCARD_HINT = 'Tap one card to discard it.';

interface ShownToast {
  key: number;
  message: string;
}

function opponentsAround(seats: string[], viewerId: string | null): string[] {
  const mine = viewerId ? seats.indexOf(viewerId) : -1;
  if (mine === -1) return seats;
  return [...seats.slice(mine + 1), ...seats.slice(0, mine)];
}

function activeSeatsOf(roster: RosterEntry[]): RosterEntry[] {
  return roster.filter((entry) => entry.status === 'active').sort((a, b) => a.order - b.order);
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
  if (selected.length >= PURE_RUN_SIZE) return selected;
  return [...selected, card];
}

interface TurnHintInput {
  stage: TurnStage;
  canLayRun: boolean;
  canDiscard: boolean;
  selectedCount: number;
  laySelectionValid: boolean;
}

function hintFor({
  stage,
  canLayRun,
  canDiscard,
  selectedCount,
  laySelectionValid,
}: TurnHintInput): string {
  if (stage === 'draw') return DRAW_HINT;
  if (canLayRun && laySelectionValid) return LAY_HINT;
  if (!canDiscard) return MUST_LAY_HINT;
  if (selectedCount === 1) return DISCARD_HINT;
  return canLayRun ? SELECT_TO_LAY_HINT : SELECT_TO_DISCARD_HINT;
}

function isLaySelection(cards: ShowdownCardCode[]): boolean {
  return cards.length === PURE_RUN_SIZE && isPureRunCodes(cards);
}

interface DealControlProps {
  matchActive: boolean;
  enoughPlayers: boolean;
  isHost: boolean;
  pendingInviteCount: number;
  nextRound: number;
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
    return <DemoOffer gameName={gameName} busy={busy} onStart={onStartDemo} onSkip={onSkipDemo} />;
  }
  return (
    <div className="space-y-1.5">
      <DealButton label={`Shuffle & deal round ${nextRound}`} busy={busy} onDeal={onDeal} />
      <p className="text-center text-xs text-gray-500 dark:text-gray-400">
        {DECK_LABEL} · {firstPlayerName} plays first
      </p>
    </div>
  );
}

export default function LeastCountTable({
  matchId,
  hostId,
  viewerId,
  roster,
  playersById,
  roundsPlayed,
  matchActive,
  pendingInviteCount,
  onRoundScored,
  gameName,
  hostMode = false,
}: LiveTableProps) {
  const { data: game } = useLiveGameQuery<LeastCountTableView>(matchId, matchActive);
  const gameAction = useLiveActionMutation<LeastCountTableView, LiveActionInput>(matchId);
  const { addToast } = useUIStore();
  const [leftDemo, setLeftDemo] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const seatElements = useRef(new Map<string, HTMLElement>());
  const lastDealSeen = useRef<number | null>(null);
  const lastEventSeen = useRef<number | null | undefined>(undefined);
  const handSnapshot = useRef<{ dealNumber: number | null; hand: ShowdownCardCode[] } | null>(null);
  const pendingDraw = useRef<DrawSource | null>(null);

  const [selected, setSelected] = useState<ShowdownCardCode[]>([]);
  const [confirmingShow, setConfirmingShow] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [animatingDeal, setAnimatingDeal] = useState<number | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [toast, setToast] = useState<ShownToast | null>(null);
  const [drawnReveal, setDrawnReveal] = useState<{ id: number; cards: ShowdownCardCode[] } | null>(
    null
  );
  const [handOrderState, setHandOrderState] = useState<{
    key: string | null;
    order: ShowdownCardCode[];
  }>({ key: null, order: [] });

  const table = game?.table ?? null;
  const phase = game?.phase ?? 'idle';
  const version = game?.version ?? 0;
  const busy = gameAction.isPending;
  const locked = busy || !matchActive;
  const isHost = viewerId === hostId;
  const myHand = table?.myHand ?? null;
  const actsAsSpectator = hostMode || myHand === null;
  const seatedViewerId = actsAsSpectator ? null : viewerId;
  const myTurn = !actsAsSpectator && table !== null && table.turnPlayerId === viewerId;
  const isParticipant = isHost || roster.some((entry) => entry.userId === viewerId);
  const demoRound = game?.demo.round ?? false;
  const coachCard = leftDemo ? null : (game?.demo.coach ?? null);
  const offerDemo = !!game?.demo.offered && roundsPlayed === 0 && isHost && matchActive;
  const nameOf = useCallback(
    (playerId: string) => playersById[playerId]?.name ?? 'Player',
    [playersById]
  );

  const dealNumber = table?.dealNumber ?? null;
  const lastEvent = table?.lastEvent ?? null;
  const lastEventSeq = lastEvent?.seq ?? null;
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
    const isFreshDeal =
      seen === null ? lastEventSeq === null && phase === 'playing' : dealNumber > seen;
    if (!isFreshDeal) return;
    setAnimatingDeal(dealNumber);
    setSelected([]);
    setDrawnReveal(null);
    setLeftDemo(false);
    pendingDraw.current = null;
  }, [dealNumber, lastEventSeq, phase]);

  useEffect(() => {
    const previous = handSnapshot.current;
    handSnapshot.current = { dealNumber, hand: myHand ?? [] };
    if (!previous || previous.dealNumber !== dealNumber || !myHand || actsAsSpectator) return;
    const newCards = addedHandCards(previous.hand, myHand);
    if (newCards.length === 0) return;
    const drewFromOpen = pendingDraw.current === 'open';
    pendingDraw.current = null;
    if (drewFromOpen) return;
    setDrawnReveal((current) => ({
      id: (current?.id ?? 0) + 1,
      cards: [...(current?.cards ?? []), ...newCards],
    }));
  }, [myHand, dealNumber, actsAsSpectator]);

  useEffect(() => {
    const previous = lastEventSeen.current;
    lastEventSeen.current = lastEventSeq;
    if (previous === undefined || !lastEvent || lastEventSeq === previous) return;
    const message = describeLeastCountEvent(lastEvent, seatedViewerId, nameOf);
    if (message) setToast({ key: lastEvent.seq, message });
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
    if (!myTurn) setSelected([]);
  }, [myTurn]);

  const finishDealAnimation = useCallback(() => setAnimatingDeal(null), []);
  const finishDrawnReveal = useCallback(() => setDrawnReveal(null), []);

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

  const seatIdsKey = table?.seats.map((seat) => seat.playerId).join(SEAT_KEY_SEPARATOR) ?? '';
  const firstPlayerId = table?.firstPlayerId ?? null;
  const dealOrder = useMemo(() => {
    const seatIds = seatIdsKey ? seatIdsKey.split(SEAT_KEY_SEPARATOR) : [];
    if (!firstPlayerId) return seatIds;
    return dealOrderFor(seatIds, seatIds.indexOf(firstPlayerId));
  }, [seatIdsKey, firstPlayerId]);

  const runAction = (input: LiveActionInput, onSuccess?: () => void) => {
    gameAction.mutate(input, {
      onSuccess,
      onError: (err) => {
        pendingDraw.current = null;
        addToast({ type: 'error', message: err.message || 'That move did not go through.' });
      },
    });
  };

  const sendMove = (move: LeastCountMove, onSuccess?: () => void) =>
    runAction({ action: 'play', version, move }, onSuccess);

  const liveSelected = myHand ? selected.filter((card) => myHand.includes(card)) : [];
  const laySelectionValid = isLaySelection(liveSelected);
  const canLayRun = !!table && table.canLayRun;
  const pointsInHand = myHand ? handPoints(myHand.map(cardOf)) : 0;
  const wildRank = table?.wildRank ?? null;
  const wildCards =
    myHand && wildRank ? myHand.filter((card) => parseShowdownCard(card).rank === wildRank) : [];
  const revealingCards = drawnReveal?.cards ?? [];
  const orderedHand = myHand ? mergeHandOrder(handOrder, myHand) : [];
  const visibleHand =
    animatingDeal !== null || !myHand
      ? []
      : orderedHand.filter((card) => !revealingCards.includes(card));

  const handleDraw = (from: DrawSource) => {
    pendingDraw.current = from;
    sendMove({ type: 'draw', from });
  };

  const handleLay = () => sendMove({ type: 'lay-run', cards: liveSelected }, () => setSelected([]));

  const handleDiscard = () => {
    const [card] = liveSelected;
    if (card) sendMove({ type: 'discard', card }, () => setSelected([]));
  };

  const handleShow = () => {
    setConfirmingShow(false);
    sendMove({ type: 'show' });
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
                  ? `${demoRound ? 'Demo · ' : ''}Round ${table.round} · ${DECK_LABEL}`
                  : 'Least Count table'}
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

        {table ? (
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
              ).map((playerId) => {
                const seat = table.seats.find((entry) => entry.playerId === playerId);
                return (
                  <OpponentSeat
                    key={playerId}
                    name={nameOf(playerId)}
                    profilePicUrl={playersById[playerId]?.profilePicUrl ?? null}
                    cardCount={seat?.cardCount ?? 0}
                    isTurn={table.turnPlayerId === playerId}
                    isFirst={table.firstPlayerId === playerId}
                    seatRef={seatRefFor(playerId)}
                    compact={hostMode}
                  />
                );
              })}
            </div>

            <div className="mb-2 flex min-h-[2.25rem] items-center justify-center">
              <AnimatePresence mode="wait">
                {toast && (
                  <motion.div
                    key={toast.key}
                    role="status"
                    className="w-full max-w-md rounded-xl bg-gray-900/90 px-3 py-2 text-center text-xs font-semibold text-white shadow-lg dark:bg-white/95 dark:text-gray-900 sm:text-sm"
                    initial={{ y: -6, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -6, opacity: 0 }}
                  >
                    {toast.message}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <LeastCountPiles
              openCard={table.openCard}
              openPileCount={table.openPileCount}
              closedCount={table.closedCount}
              tipluCard={table.tipluCard}
              wildRank={wildRank}
              offerOpen={table.canPickOpen}
              offerClosed={table.canDrawClosed}
              busy={locked}
              onPickOpen={() => handleDraw('open')}
              onPickClosed={() => handleDraw('closed')}
              deckRef={deckRef}
              compact={hostMode}
            />

            {table.seats.some((seat) => seat.laidRun) && (
              <div className="mt-3 flex flex-wrap justify-center gap-3">
                {table.seats
                  .filter((seat) => seat.laidRun)
                  .map((seat) => (
                    <div key={seat.playerId} className="flex flex-col items-center gap-1">
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                        {seat.playerId === viewerId
                          ? 'Your sequence'
                          : `${nameOf(seat.playerId)}'s sequence`}
                      </span>
                      <div className="flex gap-1">
                        {(seat.laidRun ?? []).map((card) => (
                          <PlayingCard key={card} code={card} size="xs" />
                        ))}
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {!actsAsSpectator && myHand ? (
              <LeastCountHandArea
                hand={visibleHand}
                pointsInHand={pointsInHand}
                selected={liveSelected}
                wildCards={wildCards}
                hint={hintFor({
                  stage: table.stage,
                  canLayRun,
                  canDiscard: table.canDiscard,
                  selectedCount: liveSelected.length,
                  laySelectionValid,
                })}
                myTurn={myTurn}
                isDrawStage={table.stage === 'draw'}
                openCard={table.openCard}
                canPickOpen={table.canPickOpen}
                canDrawClosed={table.canDrawClosed}
                canLayRun={canLayRun}
                canDiscard={table.canDiscard && liveSelected.length === 1}
                canShow={table.canShow && matchActive}
                laySelectionValid={laySelectionValid}
                busy={locked || animatingDeal !== null}
                onToggle={(card) => setSelected((current) => withCardToggled(current, card))}
                onReorder={(visibleOrder) => applyHandOrder(mergeHandOrder(visibleOrder, myHand))}
                onSort={() => applyHandOrder(sortShowdownHand(myHand))}
                onPickOpen={() => handleDraw('open')}
                onPickClosed={() => handleDraw('closed')}
                onLayRun={handleLay}
                onDiscard={handleDiscard}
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
              The tiplu is set under the deck when the host deals.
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
            cardsPerPlayer={HAND_SIZE}
          />
        )}

        {drawnReveal && table && !actsAsSpectator && (
          <DrawnCardReveal
            key={drawnReveal.id}
            cards={drawnReveal.cards}
            jokerRank={null}
            containerRef={rootRef}
            originRef={deckRef}
            targetRef={handRef}
            onLanded={finishDrawnReveal}
          />
        )}

        <AnimatePresence>
          {revealOpen && table?.reveal && (
            <LeastCountRevealPanel
              key={table.dealNumber}
              reveal={table.reveal}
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
          message="Your nine cards make three groups with a sequence. The round ends now and everyone else is scored."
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
