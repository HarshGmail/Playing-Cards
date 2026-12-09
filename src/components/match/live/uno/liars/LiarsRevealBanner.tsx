'use client';

import { motion } from 'framer-motion';
import type { LiarsReveal } from '@/lib/live/uno/liars/types';
import UnoCardFace from '../UnoCardFace';
import { liarsFaceOf } from './liarsCopy';

const VERDICT_TEXT: Record<LiarsReveal['verdict'], string> = {
  truth: 'Truthful',
  lie: 'A bluff',
  regular: 'A Regular card, face down',
};

interface LiarsRevealBannerProps {
  reveal: LiarsReveal;
  ownerName: string;
  revealKey: number;
}

export default function LiarsRevealBanner({ reveal, ownerName, revealKey }: LiarsRevealBannerProps) {
  return (
    <motion.div
      key={revealKey}
      role="status"
      initial={{ rotateY: 180, opacity: 0.4 }}
      animate={{ rotateY: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
      className="mx-auto flex max-w-xs items-center gap-3 rounded-xl border border-gray-200 bg-white/95 p-2 shadow dark:border-gray-600 dark:bg-gray-900/90"
    >
      <UnoCardFace size="sm" {...liarsFaceOf(reveal.code)} />
      <p className="text-xs font-semibold text-gray-900 dark:text-white">
        {ownerName}&apos;s card: {VERDICT_TEXT[reveal.verdict]}
      </p>
    </motion.div>
  );
}
