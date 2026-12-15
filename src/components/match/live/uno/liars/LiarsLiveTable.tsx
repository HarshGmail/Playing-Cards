'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import DemoCoach from '@/components/match/live/DemoCoach';
import DemoOffer from '@/components/match/live/DemoOffer';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import type { UnoColour } from '@/lib/live/uno/core/cards';
import { liarsHandPoints } from '@/lib/live/uno/liars/engine';
import { LIARS_HAND_SIZE } from '@/lib/live/uno/liars/deck';
import {
  colourOfFace,
  faceCardOf,
  isLiarsCardCode,
  WILD_LIARS_CHALLENGE,
} from '@/lib/live/uno/liars/cards';
import type { LiarsAction, LiarsOptionsView, LiarsTableView } from '@/lib/live/uno/liars/types';
import type { LiveTableProps } from '@/lib/live/tableProps';
import { useLocalHandOrder } from '@/lib/hooks/useLocalHandOrder';
import { useLiveActionMutation, useLiveGameQuery } from '@/lib/queries/liveGame';
import type { LiveActionInput } from '@/lib/schemas/live';
import { useUIStore } from '@/lib/store/uiStore';
import { DealControl, TOAST_TONE_CLASSES } from '../UnoLiveTable';
import UnoActionBar from '../UnoActionBar';
import UnoCardBack from '../UnoCardBack';
import UnoColourPicker from '../UnoColourPicker';
import UnoHand from '../UnoHand';
import UnoOpponentSeat from '../UnoOpponentSeat';
import UnoPiles from '../UnoPiles';
import UnoRoundSummary from '../UnoRoundSummary';
import { unoCardLabel, type UnoToastCopy } from '../unoCopy';
import LiarsClaimPicker, { type ClaimChoice } from './LiarsClaimPicker';
import LiarsRevealBanner from './LiarsRevealBanner';
import LiarsWildChallengePanel from './LiarsWildChallengePanel';
import { claimLabelOf, describeLiarsEvent, liarsFaceOf } from './liarsCopy';

const TOAST_VISIBLE_MS = 3600;
const DEAL_FLOURISH_MS = 900;
const DEAL_CARD_STAGGER_SECONDS = 0.07;
const DEAL_CARD_SECONDS = 0.25;
const UNO_CALL_HAND_SIZE = 2;
const MIN_PLAYERS = 2;
const SWAP_PLAYER_OPTION_CLASS =
  'rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700';
const SUBTLE_ACTION_CLASS =
  'px-1.5 py-1 text-[11px] font-semibold text-red-700 underline decoration-dotted underline-offset-2 hover:text-red-900 disabled:opacity-40 dark:text-red-300 dark:hover:text-red-200';
const SUBTLE_NEUTRAL_CLASS =
  'px-1.5 py-1 text-[11px] font-semibold text-gray-700 underline decoration-dotted underline-offset-2 hover:text-gray-900 disabled:opacity-40 dark:text-gray-300 dark:hover:text-white';

const NO_OPTIONS: LiarsOptionsView = {
  canChooseColour: false,
  canPlay: false,
  canDraw: false,
  canPass: false,
  canChallenge: false,
  canCatch: false,
  canAccept: false,
  canAnswer: false,
  canReveal: false,
};

type PlayMove = Extract<LiarsAction, { type: 'play' }>;

interface ShownToast {
  key: number;
  copy: UnoToastCopy;
}

function answerChoicesFor(hand: string[], colour: UnoColour): string[] {
  const colourCards = hand.filter((code) => colourOfFace(code) === colour);
  return colourCards.length > 0 ? colourCards : hand;
}

export default function LiarsLiveTable({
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
  const { data: game } = useLiveGameQuery<LiarsTableView>(matchId, matchActive);
  const tableAction = useLiveActionMutation<LiarsTableView, LiveActionInput>(matchId);
  const { addToast } = useUIStore();
  const [leftDemo, setLeftDemo] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [unoArmed, setUnoArmed] = useState(false);
  const [claimOpen, setClaimOpen] = useState(false);
  const [toast, setToast] = useState<ShownToast | null>(null);
  const [dealingNumber, setDealingNumber] = useState<number | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const lastEventSeen = useRef<number | null | undefined>(undefined);
  const lastDealSeen = useRef<number | null>(null);

  const table = game?.table ?? null;
  const phase = game?.phase ?? 'idle';
  const version = game?.version ?? 0;
  const busy = tableAction.isPending;
  const locked = busy || !matchActive;
  const isHost = viewerId === hostId;
  const isParticipant = isHost || roster.some((entry) => entry.userId === viewerId);
  const demoRound = game?.demo.round ?? false;
  const coachCard = leftDemo ? null : (game?.demo.coach ?? null);
  const offerDemo = !!game?.demo.offered && roundsPlayed === 0 && isHost && matchActive;
  const options = table?.options ?? NO_OPTIONS;
  const hand = hostMode ? [] : (table?.hand ?? []);
  const playable = table?.playable ?? [];
  const drawnCard = table?.drawnCard ?? null;
  const wild = table?.wildChallenge ?? null;
  const claim = table?.claim ?? null;
  const reveal = table?.reveal ?? null;
  const dealNumber = table?.dealNumber ?? null;
  const { orderedHand, saveOrder } = useLocalHandOrder(dealNumber, hand);
  const moveCount = table?.moveCount ?? 0;
  const myTurn =
    !hostMode && !!table && table.turnPlayerId === viewerId && wild === null && claim?.goingOut !== true;
  const canAct = myTurn && matchActive && !busy;
  const answerCodes = wild && options.canAnswer ? answerChoicesFor(hand, wild.colour) : [];
  const handInteractive = !locked && (myTurn || options.canAnswer);
  const handPlayable = options.canAnswer ? answerCodes : playable;

  const nameOf = (playerId: string) => playersById[playerId]?.name ?? 'Player';

  const selectedIsLiar = selected !== null && isLiarsCardCode(selected);
  const selectedIsWild = selected === WILD_LIARS_CHALLENGE;
  const selectedFace = selected ? faceCardOf(selected) : null;
  const selectedIsSeven = selectedFace?.kind === 'number' && selectedFace.value === 7 && !selectedIsLiar;
  const selectionReady =
    canAct && selected !== null && playable.includes(selected) && (drawnCard === null || selected === drawnCard);
  const faceUpEnabled = selectionReady && !selectedIsLiar && !selectedIsWild && !selectedIsSeven;
  const bluffEnabled = selectionReady && selectedIsLiar;
  const wildEnabled = selectionReady && selectedIsWild;
  const sevenEnabled = selectionReady && selectedIsSeven;

  const lastEvent = table?.lastEvent ?? null;
  const eventSeq = lastEvent?.seq ?? null;
  const scoredDeal = phase === 'revealed' && game?.roundRecorded ? dealNumber : null;
  const enoughPlayers = roster.filter((entry) => entry.status === 'active').length >= MIN_PLAYERS;

  useEffect(() => {
    const previous = lastEventSeen.current;
    lastEventSeen.current = eventSeq;
    if (previous === undefined || !lastEvent || eventSeq === previous) return;
    const copy = describeLiarsEvent(lastEvent, nameOf);
    if (copy) setToast({ key: lastEvent.seq, copy });
  }, [eventSeq, lastEvent, playersById]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    setSelected(null);
    setClaimOpen(false);
  }, [moveCount]);

  useEffect(() => {
    if (dealNumber === null) return;
    const seen = lastDealSeen.current;
    lastDealSeen.current = dealNumber;
    if (seen === dealNumber || moveCount !== 0 || phase !== 'playing') return;
    setLeftDemo(false);
    setDealingNumber(dealNumber);
  }, [dealNumber, moveCount, phase]);

  useEffect(() => {
    if (dealingNumber === null) return;
    const timer = window.setTimeout(() => setDealingNumber(null), DEAL_FLOURISH_MS);
    return () => window.clearTimeout(timer);
  }, [dealingNumber]);

  useEffect(() => {
    if (scoredDeal !== null) onRoundScored();
  }, [scoredDeal, onRoundScored]);

  const sendMove = (move: LiarsAction, onDone?: () => void) => {
    tableAction.mutate(
      { action: 'play', version, move },
      {
        onSuccess: () => onDone?.(),
        onError: (err) => addToast({ type: 'error', message: err.message || 'That move did not go through.' }),
      }
    );
  };

  const runLifecycle = (input: LiveActionInput) => {
    tableAction.mutate(input, {
      onError: (err) => addToast({ type: 'error', message: err.message || 'That did not go through.' }),
    });
  };

  const finishPlay = () => {
    setSelected(null);
    setUnoArmed(false);
    setClaimOpen(false);
  };

  const playCard = (card: string, extra: Omit<PlayMove, 'type' | 'card' | 'uno'> = {}) => {
    const uno = unoArmed && hand.length === UNO_CALL_HAND_SIZE ? true : undefined;
    sendMove({ type: 'play', card, uno, ...extra }, finishPlay);
  };

  const playBluff = (choice: ClaimChoice) => {
    if (!selected) return;
    playCard(selected, { faceDown: true, claim: choice.claim, colour: choice.colour, swapWith: choice.swapWith });
  };

  const handleDeal = () => runLifecycle({ action: 'deal', version });
  const handleStartDemo = () => runLifecycle({ action: 'start-demo', version });
  const handleSkipDemo = () => runLifecycle({ action: 'skip-demo', version });
  const handleAdvanceCoach = (stepId: string) => runLifecycle({ action: 'dismiss-coach', version, stepId });
  const handleCancel = () => {
    setConfirmingCancel(false);
    runLifecycle({ action: demoRound ? 'end-demo' : 'cancel', version });
  };

  const nextRound = roundsPlayed + 1;
  const showCancelButton = phase === 'playing' && isHost;
  const drawLabel = table?.penalty ? `Take ${table.penalty.amount}` : 'Draw';
  const opponents = table ? table.seats.filter((seat) => seat.playerId !== viewerId) : [];
  const swapOpponents = opponents.map((seat) => ({ id: seat.playerId, name: nameOf(seat.playerId) }));
  const penaltyTargetName = table?.penalty ? nameOf(table.penalty.targetId) : null;
  const hiddenClaim = table?.openHidden ? claimLabelOf(table.openCard) : null;
  const openFace = table ? { ...liarsFaceOf(table.openCard), liar: table.openLiar } : null;

  const dealControl = (
    <DealControl
      matchActive={matchActive}
      enoughPlayers={enoughPlayers}
      isHost={isHost}
      pendingInviteCount={pendingInviteCount}
      nextRound={nextRound}
      hostName={nameOf(hostId)}
      busy={busy}
      offerDemo={offerDemo}
      gameName={gameName}
      onDeal={handleDeal}
      onStartDemo={handleStartDemo}
      onSkipDemo={handleSkipDemo}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Card table"
        className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {table ? `${demoRound ? 'Demo · ' : ''}Round ${table.round}` : "Liar's UNO table"}
          </div>
          <div className="flex items-center gap-2">
            {!hostMode && phase === 'playing' && table?.turnPlayerId && (
              <motion.span
                key={table.turnPlayerId}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                  myTurn
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
                }`}
              >
                {myTurn ? 'Your turn' : `${nameOf(table.turnPlayerId)}'s turn`}
              </motion.span>
            )}
            {showCancelButton && (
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

        {table && openFace ? (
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

            <div className="mb-3 flex flex-wrap justify-center gap-x-2 gap-y-3">
              {opponents.map((seat) => (
                <UnoOpponentSeat
                  key={seat.playerId}
                  name={nameOf(seat.playerId)}
                  profilePicUrl={playersById[seat.playerId]?.profilePicUrl ?? null}
                  cardCount={seat.cardCount}
                  isTurn={table.turnPlayerId === seat.playerId}
                  saidUno={seat.saidUno}
                  compact={hostMode}
                />
              ))}
            </div>

            <div className="mb-2 flex min-h-[2.25rem] items-center justify-center">
              <AnimatePresence mode="wait">
                {toast && (
                  <motion.div
                    key={toast.key}
                    role="status"
                    className={`w-full max-w-md rounded-xl px-3 py-2 text-center text-xs font-semibold shadow-lg sm:text-sm ${TOAST_TONE_CLASSES[toast.copy.tone]}`}
                    initial={{ y: -6, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -6, opacity: 0 }}
                  >
                    {toast.copy.message}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <UnoPiles
              openCard={table.openCard}
              openFace={openFace}
              hiddenClaim={hiddenClaim}
              activeColour={table.activeColour}
              direction={table.direction}
              drawPileCount={table.drawPileCount}
              canDraw={options.canDraw && !locked}
              drawLabel={drawLabel}
              busy={locked}
              onDraw={() => sendMove({ type: 'draw' })}
            />

            {reveal && (
              <div className="mt-3">
                <LiarsRevealBanner reveal={reveal} ownerName={nameOf(reveal.playerId)} revealKey={eventSeq ?? 0} />
              </div>
            )}

            {claim && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-amber-900 dark:text-amber-200">
                <p className="font-semibold">
                  {nameOf(claim.playedById)} played a card face down, claiming {claimLabelOf(claim.claimedCode)}.
                  {claim.goingOut ? ' They are out: accept the win or challenge the card.' : ''}
                </p>
                {options.canChallenge && (
                  <button type="button" onClick={() => sendMove({ type: 'challenge' })} disabled={locked} className={SUBTLE_ACTION_CLASS}>
                    Challenge
                  </button>
                )}
                {options.canAccept && (
                  <button type="button" onClick={() => sendMove({ type: 'accept' })} disabled={locked} className={SUBTLE_NEUTRAL_CLASS}>
                    Accept the win
                  </button>
                )}
              </div>
            )}

            {table.penalty && penaltyTargetName && (
              <p className="mt-3 text-center text-xs font-semibold text-red-700 dark:text-red-300">
                {penaltyTargetName} has {table.penalty.amount} cards to draw
              </p>
            )}

            {wild && (
              <LiarsWildChallengePanel
                challenge={wild}
                nameOf={nameOf}
                viewerId={viewerId}
                canAnswer={options.canAnswer && !locked}
                canReveal={options.canReveal && !locked}
                busy={locked}
                selectedAnswer={selected !== null && answerCodes.includes(selected) ? selected : null}
                onPutDown={() => {
                  if (selected !== null) sendMove({ type: 'answer-wild-challenge', card: selected }, finishPlay);
                }}
                onReveal={(target) => sendMove({ type: 'reveal-wild-challenge', target })}
              />
            )}

            {!hostMode && (
              <div className="mt-3">
                <div className="flex items-center justify-between px-1 text-xs text-gray-600 dark:text-gray-400">
                  <span className="font-semibold uppercase tracking-wide">Your hand</span>
                  <span>
                    {hand.length} {hand.length === 1 ? 'card' : 'cards'}
                  </span>
                </div>
                {dealingNumber !== null ? (
                  <div aria-hidden className="pointer-events-none flex justify-center py-6">
                    {Array.from({ length: LIARS_HAND_SIZE }, (_, index) => (
                      <motion.div
                        key={index}
                        initial={{ opacity: 0, y: -28 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: index * DEAL_CARD_STAGGER_SECONDS,
                          duration: DEAL_CARD_SECONDS,
                        }}
                        className="-ml-6 first:ml-0"
                      >
                        <UnoCardBack size="sm" />
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <UnoHand
                    hand={orderedHand}
                    playable={handPlayable}
                    selected={selected}
                    interactive={handInteractive}
                    onReorder={saveOrder}
                    faceOf={liarsFaceOf}
                    onSelect={(code) => {
                      if (handInteractive) setSelected((current) => (current === code ? null : code));
                    }}
                  />
                )}
                {drawnCard && myTurn && (
                  <p className="text-center text-xs font-medium text-gray-700 dark:text-gray-300">
                    You drew {unoCardLabel(drawnCard)}. Play it or pass.
                  </p>
                )}
                {wildEnabled && (
                  <div className="mt-3 flex justify-center">
                    <UnoColourPicker
                      title="Play Wild Liar's Challenge for"
                      busy={locked}
                      onPick={(chosen) => playCard(WILD_LIARS_CHALLENGE, { colour: chosen })}
                    />
                  </div>
                )}
                {sevenEnabled && selected && (
                  <div className="mt-3 flex flex-col items-center gap-2">
                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">Swap hands with</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {swapOpponents.map((opponent) => (
                        <button
                          key={opponent.id}
                          type="button"
                          disabled={locked}
                          onClick={() => playCard(selected, { swapWith: opponent.id })}
                          className={SWAP_PLAYER_OPTION_CLASS}
                        >
                          {opponent.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {bluffEnabled && !claimOpen && (
                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setClaimOpen(true)}
                      disabled={locked}
                      className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
                    >
                      Play face down and claim…
                    </button>
                  </div>
                )}
                {bluffEnabled && claimOpen && (
                  <div className="mt-3 flex justify-center">
                    <LiarsClaimPicker
                      openFace={table.openCard}
                      activeColour={table.activeColour}
                      opponents={swapOpponents}
                      busy={locked}
                      onConfirm={playBluff}
                      onCancel={() => setClaimOpen(false)}
                    />
                  </div>
                )}
                <UnoActionBar
                  busy={locked}
                  canDraw={options.canDraw && !locked}
                  drawLabel={drawLabel}
                  canPass={options.canPass && !locked}
                  canChallenge={false}
                  canCatch={options.canCatch && !locked}
                  showUno={hand.length === UNO_CALL_HAND_SIZE && matchActive}
                  unoArmed={unoArmed}
                  playEnabled={faceUpEnabled}
                  onPlay={() => selected && playCard(selected)}
                  onDraw={() => sendMove({ type: 'draw' })}
                  onPass={() => sendMove({ type: 'pass' })}
                  onChallenge={() => sendMove({ type: 'challenge' })}
                  onCatch={() => sendMove({ type: 'catch' })}
                  onToggleUno={() => setUnoArmed((armed) => !armed)}
                />
                {options.canCatch && (
                  <p className="mt-1 text-center text-[11px] text-gray-500 dark:text-gray-400">
                    Someone is down to one card without calling UNO. Press Caught! before anyone acts.
                  </p>
                )}
              </div>
            )}

            {hostMode && (
              <p className="mt-4 text-center text-sm text-gray-600 dark:text-gray-400">
                Host mode: hands are hidden
              </p>
            )}

            {phase === 'revealed' && (
              <UnoRoundSummary
                table={table}
                playersById={playersById}
                demoRound={demoRound}
                faceOf={liarsFaceOf}
                scoreOf={(playerId, codes) => (table.winnerIds.includes(playerId) ? 0 : liarsHandPoints(codes))}
              />
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-[2rem] bg-gradient-to-b from-emerald-600 to-emerald-800 px-4 py-10 text-center text-emerald-50 dark:from-emerald-800 dark:to-emerald-950">
            <div className="relative h-[4.5rem] w-[3.25rem]">
              <UnoCardBack size="md" className="absolute left-0 top-0 -rotate-6" />
              <UnoCardBack size="md" className="absolute left-0 top-0 rotate-6" />
            </div>
            <p className="text-sm font-medium">Cards are shuffled on the server when the host deals.</p>
          </div>
        )}

        {phase !== 'playing' && <div className="mt-4">{dealControl}</div>}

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
