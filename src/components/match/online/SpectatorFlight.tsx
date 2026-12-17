'use client';

import { motion } from 'framer-motion';
import type { ShowdownRank } from '@/lib/cards/showdownCards';
import type { CardFlightPlan } from '@/lib/domain/spectatorCommentary';
import PlayingCard, { CardBack } from './PlayingCard';

const FLIGHT_SECONDS = 0.5;
const FLIGHT_OPACITY_TIMES = [0, 0.8, 1];
const FLIGHT_CENTERING_CLASS = '-ml-[1.625rem] -mt-9';

interface SpectatorFlightProps {
  plan: CardFlightPlan;
  jokerRank: ShowdownRank;
  onDone: () => void;
}

export default function SpectatorFlight({ plan, jokerRank, onDone }: SpectatorFlightProps) {
  return (
    <motion.div
      aria-hidden
      className={`pointer-events-none absolute z-20 ${FLIGHT_CENTERING_CLASS}`}
      style={{ left: plan.from.x, top: plan.from.y }}
      initial={{ x: 0, y: 0, opacity: 1 }}
      animate={{
        x: plan.to.x - plan.from.x,
        y: plan.to.y - plan.from.y,
        opacity: [1, 1, 0],
      }}
      transition={{
        duration: FLIGHT_SECONDS,
        delay: plan.delaySeconds,
        ease: 'easeInOut',
        opacity: {
          duration: FLIGHT_SECONDS,
          delay: plan.delaySeconds,
          times: FLIGHT_OPACITY_TIMES,
          ease: 'linear',
        },
      }}
      onAnimationComplete={onDone}
    >
      {plan.code ? (
        <PlayingCard code={plan.code} size="md" jokerRank={jokerRank} />
      ) : (
        <CardBack size="md" />
      )}
    </motion.div>
  );
}
