'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import WaitingForPlayers from '@/components/match/WaitingForPlayers';
import DemoCoach from '@/components/match/live/DemoCoach';
import DemoOffer from '@/components/match/live/DemoOffer';
import { DealButton } from '@/components/match/online/RevealPanel';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { parseUnoCard, isWildKind, UNO_PALETTES, type UnoColour } from '@/lib/live/uno/core/cards';
import { otherSide } from '@/lib/live/uno/core/faces';
import type { UnoAction, UnoOptionsView, UnoPenaltyView } from '@/lib/live/uno/core/types';
import type { LiveTableProps } from '@/lib/live/tableProps';
import { useLocalHandOrder } from '@/lib/hooks/useLocalHandOrder';
import { useLiveActionMutation, useLiveGameQuery } from '@/lib/queries/liveGame';
import type { LiveActionInput } from '@/lib/schemas/live';
import { useUIStore } from '@/lib/store/uiStore';
import UnoActionBar from './UnoActionBar';
import UnoCardBack from './UnoCardBack';
import UnoColourPicker from './UnoColourPicker';
import UnoHand from './UnoHand';
import UnoOpponentSeat from './UnoOpponentSeat';
import UnoPiles from './UnoPiles';
import UnoRoundSummary from './UnoRoundSummary';
import UnoSwapPicker from './UnoSwapPicker';
import { COLOUR_NAME, describeUnoEvent, unoCardLabel, type UnoToastCopy, type UnoToastTone } from './unoCopy';
import { CLASSIC_UNO_TABLE_VARIANT, type UnoTableSurface, type UnoTableVariant } from './unoTableVariant';

const TOAST_VISIBLE_MS = 3600;
const DEAL_FLOURISH_MS = 900;
const DEAL_CARD_STAGGER_SECONDS = 0.07;
const DEAL_CARD_SECONDS = 0.25;
const UNO_CALL_HAND_SIZE = 2;
const MIN_PLAYERS = 2;
const SEVEN_VALUE = 7;
const COLOUR_LATER_KIND = 'wild-color-roulette';

export const TOAST_TONE_CLASSES: Record<UnoToastTone, string> = {
  info: 'bg-gray-900/90 text-white dark:bg-white/95 dark:text-gray-900',
  skip: 'bg-sky-600 text-white',
  draw: 'bg-red-600 text-white',
  uno: 'bg-amber-500 text-amber-950',
  caught: 'bg-fuchsia-600 text-white',
};

const NO_OPTIONS: UnoOptionsView = {
  canChooseColour: false,
  canPlay: false,
  canDraw: false,
  canPass: false,
  canChallenge: false,
  canCatch: false,
};

interface ShownToast {
  key: number;
  copy: UnoToastCopy;
}

function takeLabelFor(penalty: UnoPenaltyView): string {
  if (penalty.untilColour) return `Draw until ${COLOUR_NAME[penalty.untilColour]}`;
  return `Take ${penalty.amount}`;
}

function penaltyCopyFor(penalty: UnoPenaltyView, targetName: string): string {
  if (penalty.untilColour) return `${targetName} keeps drawing until ${COLOUR_NAME[penalty.untilColour]}`;
  return `${targetName} has ${penalty.amount} cards to draw`;
}

function challengeSuffixFor(penalty: UnoPenaltyView): string {
  return penalty.source === 'wild-draw-four' ? ', or challenge the Wild Draw Four' : ', or challenge it';
}

interface DealControlProps {
  matchActive: boolean;
  enoughPlayers: boolean;
  isHost: boolean;
  pendingInviteCount: number;
  nextRound: number;
  hostName: string;
  busy: boolean;
  offerDemo: boolean;
  gameName: string;
  onDeal: () => void;
  onStartDemo: () => void;
  onSkipDemo: () => void;
}

export function DealControl({
  matchActive,
  enoughPlayers,
  isHost,
  pendingInviteCount,
  nextRound,
  hostName,
  busy,
  offerDemo,
  gameName,
  onDeal,
  onStartDemo,
  onSkipDemo,
}: DealControlProps) {
  if (!matchActive) {
    return <p className="text-center text-sm text-gray-600 dark:text-gray-400">This match has ended.</p>;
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
  return <DealButton label={`Shuffle & deal round ${nextRound}`} busy={busy} onDeal={onDeal} />;
}

export default function UnoLiveTable({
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
  variant = CLASSIC_UNO_TABLE_VARIANT,
}: LiveTableProps & { variant?: UnoTableVariant }) {
  const { data: game } = useLiveGameQuery<UnoTableSurface>(matchId, matchActive);
  const tableAction = useLiveActionMutation<UnoTableSurface, LiveActionInput>(matchId);
  const { addToast } = useUIStore();
  const [leftDemo, setLeftDemo] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [unoArmed, setUnoArmed] = useState(false);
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
  const dealNumber = table?.dealNumber ?? null;
  const { orderedHand, saveOrder } = useLocalHandOrder(dealNumber, hand);
  const moveCount = table?.moveCount ?? 0;
  const myTurn = !hostMode && !!table && table.turnPlayerId === viewerId && table.colourChoicePlayerId === null;
  const canAct = myTurn && matchActive && !busy;
  const palette = UNO_PALETTES[table?.side ?? 'light'];
  const tableSide = variant.hasSides ? (table?.side ?? 'light') : undefined;
  const visibleSide = tableSide === undefined ? undefined : otherSide(tableSide);
  const SideBadge = variant.SideBadge;

  const nameOf = (playerId: string) => playersById[playerId]?.name ?? 'Player';

  const selectedCard = selected ? parseUnoCard(selected) : null;
  const selectedIsWild = selectedCard !== null && isWildKind(selectedCard.kind);
  const selectionPlayable =
    selected !== null &&
    (playable.includes(selected) || (selectedIsWild && table?.penalty === null));
  const playEnabled =
    canAct && selectionPlayable && (drawnCard === null || selected === drawnCard);
  const selectedNeedsColour = selectedIsWild && selectedCard?.kind !== COLOUR_LATER_KIND;
  const selectedIsSwap = selectedCard?.kind === 'number' && selectedCard.value === SEVEN_VALUE;
  const pickingWild = playEnabled && selectedNeedsColour;
  const pickingSwap = playEnabled && variant.swapsHands && selectedIsSwap;

  const lastEvent = table?.lastEvent ?? null;
  const eventSeq = lastEvent?.seq ?? null;
  const scoredDeal = phase === 'revealed' && game?.roundRecorded ? dealNumber : null;
  const enoughPlayers = roster.filter((entry) => entry.status === 'active').length >= MIN_PLAYERS;

  useEffect(() => {
    const previous = lastEventSeen.current;
    lastEventSeen.current = eventSeq;
    if (previous === undefined || !lastEvent || eventSeq === previous) return;
    const copy = describeUnoEvent(lastEvent, nameOf);
    if (copy) setToast({ key: lastEvent.seq, copy });
  }, [eventSeq, lastEvent, playersById]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    setSelected(null);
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

  const sendMove = (move: UnoAction, onDone?: () => void) => {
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

  const playSelected = (colour?: UnoColour, target?: string) => {
    if (!selected) return;
    const uno = unoArmed && hand.length === UNO_CALL_HAND_SIZE ? true : undefined;
    sendMove({ type: 'play', card: selected, colour, uno, target }, () => {
      setSelected(null);
      setUnoArmed(false);
    });
  };

  const handleDeal = () => runLifecycle({ action: 'deal', version });
  const handleStartDemo = () => runLifecycle({ action: 'start-demo', version });
  const handleSkipDemo = () => runLifecycle({ action: 'skip-demo', version });
  const handleAdvanceCoach = (stepId: string) => runLifecycle({ action: 'dismiss-coach', version, stepId });
  const handleCancel = () => {
    setConfirmingCancel(false);
    runLifecycle({ action: demoRound ? 'end-demo' : 'cancel', version });
  };

  const turnName = table?.turnPlayerId ? nameOf(table.turnPlayerId) : null;
  const nextRound = roundsPlayed + 1;
  const showCancelButton = phase === 'playing' && isHost;
  const drawLabel = table?.penalty ? takeLabelFor(table.penalty) : 'Draw';
  const opponents = table ? table.seats.filter((seat) => seat.playerId !== viewerId) : [];
  const swapTargets = opponents
    .filter((seat) => !seat.eliminated)
    .map((seat) => ({ playerId: seat.playerId, name: nameOf(seat.playerId) }));
  const viewerOut = table?.seats.some((seat) => seat.playerId === viewerId && seat.eliminated === true) ?? false;
  const penaltyTargetName = table?.penalty ? nameOf(table.penalty.targetId) : null;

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
            {table ? `${demoRound ? 'Demo · ' : ''}Round ${table.round}` : 'UNO table'}
          </div>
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
                  eliminated={seat.eliminated === true}
                  visibleFaces={seat.visibleFaces ?? null}
                  visibleSide={visibleSide}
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

            {SideBadge && tableSide && (
              <div className="mb-3 flex justify-center">
                <SideBadge side={tableSide} />
              </div>
            )}

            <UnoPiles
              openCard={table.openCard}
              activeColour={table.activeColour}
              direction={table.direction}
              drawPileCount={table.drawPileCount}
              drawTopCode={table.drawPileTop ?? null}
              side={tableSide}
              canDraw={options.canDraw && !locked}
              drawLabel={drawLabel}
              busy={locked}
              onDraw={() => sendMove({ type: 'draw' })}
            />

            {table.penalty && penaltyTargetName && (
              <p className="mt-3 text-center text-xs font-semibold text-red-700 dark:text-red-300">
                {penaltyCopyFor(table.penalty, penaltyTargetName)}
                {options.canChallenge ? challengeSuffixFor(table.penalty) : ''}
              </p>
            )}

            {table.penalty && variant.stackHint && table.penalty.targetId === viewerId && (
              <p className="mt-1 text-center text-xs text-red-700 dark:text-red-300">{variant.stackHint}</p>
            )}

            {options.canChooseColour && (
              <div className="mt-3 flex justify-center">
                <UnoColourPicker
                  title={variant.colourChoiceTitle}
                  busy={locked}
                  colours={palette}
                  onPick={(colour) => sendMove(variant.colourChoiceAction(colour))}
                />
              </div>
            )}

            {!hostMode && (
              <div className="mt-3">
                <div className="flex items-center justify-between px-1 text-xs text-gray-600 dark:text-gray-400">
                  <span className="font-semibold uppercase tracking-wide">Your hand</span>
                  <span>
                    {hand.length} {hand.length === 1 ? 'card' : 'cards'}
                  </span>
                </div>
                {viewerOut && (
                  <p className="pt-2 text-center text-xs font-semibold text-red-700 dark:text-red-300">
                    You are out. Watch the rest of the round.
                  </p>
                )}
                {dealingNumber !== null ? (
                  <div aria-hidden className="pointer-events-none flex justify-center py-6">
                    {Array.from({ length: variant.handSize }, (_, index) => (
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
                    playable={playable}
                    selected={selected}
                    interactive={myTurn && !locked}
                    side={tableSide}
                    onReorder={saveOrder}
                    onSelect={(code) => {
                      if (myTurn && !locked) setSelected((current) => (current === code ? null : code));
                    }}
                  />
                )}
                {drawnCard && myTurn && (
                  <p className="text-center text-xs font-medium text-gray-700 dark:text-gray-300">
                    You drew {unoCardLabel(drawnCard)}. {variant.drawnHint}
                  </p>
                )}
                {pickingWild && (
                  <div className="mt-3 flex justify-center">
                    <UnoColourPicker
                      title={`Play ${unoCardLabel(selected ?? '')} as`}
                      busy={locked}
                      colours={palette}
                      onPick={(colour) => playSelected(colour)}
                    />
                  </div>
                )}
                {pickingSwap && (
                  <div className="mt-3 flex justify-center">
                    <UnoSwapPicker
                      title="Swap hands with"
                      options={swapTargets}
                      busy={locked}
                      onPick={(playerId) => playSelected(undefined, playerId)}
                    />
                  </div>
                )}
                <UnoActionBar
                  busy={locked}
                  canDraw={options.canDraw && !locked}
                  drawLabel={drawLabel}
                  canPass={options.canPass && !locked}
                  canChallenge={options.canChallenge && !locked}
                  canCatch={options.canCatch && !locked}
                  showUno={hand.length === UNO_CALL_HAND_SIZE && matchActive}
                  unoArmed={unoArmed}
                  playEnabled={playEnabled && !selectedNeedsColour && !pickingSwap}
                  onPlay={() => playSelected()}
                  onDraw={() => sendMove({ type: 'draw' })}
                  onPass={() => sendMove({ type: 'pass' })}
                  onChallenge={() => sendMove({ type: 'challenge' })}
                  onCatch={() => sendMove({ type: 'catch' })}
                  onToggleUno={() => setUnoArmed((armed) => !armed)}
                />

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
                pointsOf={(hand) => variant.pointsOf(hand, table.side ?? 'light')}
                side={tableSide}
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
