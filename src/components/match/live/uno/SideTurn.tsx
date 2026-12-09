'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { UnoSide } from '@/lib/live/uno/core/faces';

const TURN_SECONDS = 0.45;
const TURN_FROM = { rotateY: 90, opacity: 0 };
const TURN_TO = { rotateY: 0, opacity: 1 };

interface SideTurnProps {
  side: UnoSide | undefined;
  children: ReactNode;
}

export default function SideTurn({ side, children }: SideTurnProps) {
  if (side === undefined) return <>{children}</>;
  return (
    <motion.div
      key={side}
      initial={TURN_FROM}
      animate={TURN_TO}
      transition={{ duration: TURN_SECONDS, ease: 'easeOut' }}
      style={{ transformPerspective: 600 }}
    >
      {children}
    </motion.div>
  );
}
