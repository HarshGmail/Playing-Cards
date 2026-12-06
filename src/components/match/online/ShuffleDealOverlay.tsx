'use client';

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { HAND_SIZE } from '@/lib/cards/showdownCards';
import { CardBack } from './PlayingCard';

const SHUFFLE_STACK_SIZE = 14;
const SHUFFLE_SECONDS = 1.8;
const RIFFLE_STAGGER_SECONDS = 0.025;
const DEAL_STAGGER_SECONDS = 0.07;
const DEAL_FLIGHT_SECONDS = 0.4;
const SETTLE_SECONDS = 0.3;
const MS_PER_SECOND = 1000;
const CUT_SPREAD_PX = 48;
const RIFFLE_SPREAD_PX = 38;
const CUT_TILT_DEGREES = 12;
const STACK_STEP_PX = 0.6;
const SHUFFLE_TIMES = [0, 0.16, 0.3, 0.48, 0.62, 0.8, 1];
const CENTERED_MD_CARD = '-ml-[1.625rem] -mt-9';

interface Point {
  x: number;
  y: number;
}

interface Layout {
  origin: Point;
  targets: Point[];
}

interface ShuffleDealOverlayProps {
  containerRef: RefObject<HTMLElement>;
  originRef: RefObject<HTMLElement>;
  targetFor: (playerId: string) => HTMLElement | null;
  dealOrder: string[];
  onDone: () => void;
}

function centerWithin(element: HTMLElement, container: HTMLElement): Point {
  const box = element.getBoundingClientRect();
  const frame = container.getBoundingClientRect();
  return { x: box.left + box.width / 2 - frame.left, y: box.top + box.height / 2 - frame.top };
}

function shuffleKeyframes(index: number) {
  const side = index % 2 === 0 ? -1 : 1;
  const stackLift = -index * STACK_STEP_PX;
  return {
    x: [
      0,
      side * CUT_SPREAD_PX,
      side * CUT_SPREAD_PX,
      0,
      side * RIFFLE_SPREAD_PX,
      side * RIFFLE_SPREAD_PX,
      0,
    ],
    y: [
      stackLift,
      stackLift - 6,
      stackLift - 6,
      stackLift,
      stackLift - 4,
      stackLift - 4,
      stackLift,
    ],
    rotate: [
      0,
      -side * CUT_TILT_DEGREES,
      -side * CUT_TILT_DEGREES,
      0,
      side * CUT_TILT_DEGREES,
      side * CUT_TILT_DEGREES,
      0,
    ],
  };
}

const SHUFFLE_FRAMES = Array.from({ length: SHUFFLE_STACK_SIZE }, (_, index) =>
  shuffleKeyframes(index)
);

function totalDurationMs(cardCount: number): number {
  const seconds =
    SHUFFLE_SECONDS + cardCount * DEAL_STAGGER_SECONDS + DEAL_FLIGHT_SECONDS + SETTLE_SECONDS;
  return seconds * MS_PER_SECOND;
}

export default function ShuffleDealOverlay({
  containerRef,
  originRef,
  targetFor,
  dealOrder,
  onDone,
}: ShuffleDealOverlayProps) {
  const reduceMotion = useReducedMotion();
  const [layout, setLayout] = useState<Layout | null>(null);
  const [dealing, setDealing] = useState(false);
  const dealtCount = HAND_SIZE * dealOrder.length;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const origin = originRef.current;
    const targetElements = dealOrder.map(targetFor);
    if (!container || !origin || targetElements.some((element) => !element)) return;
    setLayout({
      origin: centerWithin(origin, container),
      targets: targetElements.map((element) => centerWithin(element!, container)),
    });
  }, [containerRef, originRef, targetFor, dealOrder]);

  useEffect(() => {
    if (reduceMotion) {
      onDone();
      return;
    }
    const dealTimer = window.setTimeout(() => setDealing(true), SHUFFLE_SECONDS * MS_PER_SECOND);
    const doneTimer = window.setTimeout(onDone, totalDurationMs(dealtCount));
    return () => {
      window.clearTimeout(dealTimer);
      window.clearTimeout(doneTimer);
    };
  }, [reduceMotion, onDone, dealtCount]);

  if (reduceMotion || !layout) return null;

  const { origin, targets } = layout;

  return (
    <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
      <div className="absolute inset-0 rounded-2xl bg-black/10 dark:bg-black/30" />
      <div className="absolute" style={{ left: origin.x, top: origin.y }}>
        {!dealing &&
          Array.from({ length: SHUFFLE_STACK_SIZE }, (_, index) => (
            <motion.div
              key={`shuffle-${index}`}
              className="absolute"
              initial={false}
              animate={SHUFFLE_FRAMES[index]}
              transition={{
                duration: SHUFFLE_SECONDS,
                times: SHUFFLE_TIMES,
                ease: 'easeInOut',
                delay: Math.floor(index / 2) * RIFFLE_STAGGER_SECONDS,
              }}
            >
              <CardBack size="md" className={CENTERED_MD_CARD} />
            </motion.div>
          ))}
        {dealing &&
          Array.from({ length: dealtCount }, (_, index) => {
            const target = targets[index % dealOrder.length];
            return (
              <motion.div
                key={`deal-${index}`}
                className="absolute"
                initial={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }}
                animate={{
                  x: target.x - origin.x,
                  y: target.y - origin.y,
                  rotate: [0, 180, 360],
                  scale: 0.7,
                  opacity: [1, 1, 0],
                }}
                transition={{
                  duration: DEAL_FLIGHT_SECONDS,
                  delay: index * DEAL_STAGGER_SECONDS,
                  ease: 'easeOut',
                }}
              >
                <CardBack size="md" className={CENTERED_MD_CARD} />
              </motion.div>
            );
          })}
      </div>
    </div>
  );
}
