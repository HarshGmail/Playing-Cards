'use client';

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { ShowdownCardCode, ShowdownRank } from '@/lib/cards/showdownCards';
import { centerWithin, type Point } from './elementGeometry';
import PlayingCard from './PlayingCard';

const SHOW_MS = 1200;
const FLIGHT_SECONDS = 0.55;
const MS_PER_SECOND = 1000;
const SHOWN_SCALE = 1.6;
const LANDED_SCALE = 0.6;
const SHOW_TRANSITION = { duration: 0.3, ease: 'easeOut' } as const;
const FLIGHT_TRANSITION = { duration: FLIGHT_SECONDS, ease: 'easeInOut' } as const;
const ENTRANCE = { scale: 0.6, opacity: 0 };
const SHOWN = { scale: SHOWN_SCALE, opacity: 1, x: 0, y: 0 };

interface Layout {
  origin: Point;
  target: Point;
}

interface DrawnCardRevealProps {
  cards: ShowdownCardCode[];
  jokerRank: ShowdownRank | null;
  containerRef: RefObject<HTMLElement>;
  originRef: RefObject<HTMLElement>;
  targetRef: RefObject<HTMLElement>;
  onLanded: (cards: ShowdownCardCode[]) => void;
}

export default function DrawnCardReveal({
  cards,
  jokerRank,
  containerRef,
  originRef,
  targetRef,
  onLanded,
}: DrawnCardRevealProps) {
  const reduceMotion = useReducedMotion();
  const [layout, setLayout] = useState<Layout | null>(null);
  const [flying, setFlying] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const origin = originRef.current;
    const target = targetRef.current;
    if (!container || !origin || !target) return;
    setLayout({
      origin: centerWithin(origin, container),
      target: centerWithin(target, container),
    });
  }, [containerRef, originRef, targetRef]);

  useEffect(() => {
    const flyTimer = reduceMotion ? null : window.setTimeout(() => setFlying(true), SHOW_MS);
    const landTimer = window.setTimeout(
      () => onLanded(cards),
      reduceMotion ? SHOW_MS : SHOW_MS + FLIGHT_SECONDS * MS_PER_SECOND
    );
    return () => {
      if (flyTimer !== null) window.clearTimeout(flyTimer);
      window.clearTimeout(landTimer);
    };
  }, [reduceMotion, onLanded, cards]);

  if (!layout) return null;

  const flight = {
    x: layout.target.x - layout.origin.x,
    y: layout.target.y - layout.origin.y,
    scale: LANDED_SCALE,
    opacity: 0,
  };

  return (
    <div role="status" className="pointer-events-none absolute inset-0 z-30">
      <div
        className="absolute flex h-0 w-0 items-center justify-center"
        style={{ left: layout.origin.x, top: layout.origin.y }}
      >
        <motion.div
          className="flex flex-col items-center gap-2"
          initial={ENTRANCE}
          animate={flying ? flight : SHOWN}
          transition={flying ? FLIGHT_TRANSITION : SHOW_TRANSITION}
        >
          <span className="rounded-full bg-gray-900/80 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
            You drew
          </span>
          <div className="flex gap-2">
            {cards.map((card) => (
              <PlayingCard key={card} code={card} size="md" jokerRank={jokerRank} />
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
