'use client';

import { motion } from 'framer-motion';
import type { UnoColour } from '@/lib/live/uno/core/cards';
import type { LiarsReveal, LiarsWildChallengeView } from '@/lib/live/uno/liars/types';
import UnoCardBack from '../UnoCardBack';
import UnoCardFace from '../UnoCardFace';
import { COLOUR_NAME } from '../unoCopy';
import { liarsFaceOf } from './liarsCopy';

const REVEAL_TEXT: Record<LiarsReveal['verdict'], string> = {
  truth: 'Told the truth',
  lie: 'Caught: takes the card back and draws 1',
  regular: 'Caught',
};

interface LiarsWildChallengePanelProps {
  challenge: LiarsWildChallengeView;
  nameOf: (playerId: string) => string;
  viewerId: string | null;
  canAnswer: boolean;
  canReveal: boolean;
  busy: boolean;
  selectedAnswer: string | null;
  onPutDown: () => void;
  onReveal: (playerId: string) => void;
}

function colourNameOf(colour: UnoColour): string {
  return COLOUR_NAME[colour];
}

export default function LiarsWildChallengePanel({
  challenge,
  nameOf,
  viewerId,
  canAnswer,
  canReveal,
  busy,
  selectedAnswer,
  onPutDown,
  onReveal,
}: LiarsWildChallengePanelProps) {
  const colourName = colourNameOf(challenge.colour);
  const revealedIds = new Set(challenge.reveals.map((reveal) => reveal.playerId));
  const toReveal = challenge.answeredIds.filter((id) => !revealedIds.has(id));
  const chooserName = nameOf(challenge.chooserId);
  return (
    <section
      aria-label="Wild Liar's Challenge"
      className="mt-3 flex flex-col items-center gap-3 rounded-xl border border-fuchsia-200 bg-fuchsia-50/60 p-3 text-center dark:border-fuchsia-900 dark:bg-fuchsia-950/30"
    >
      <p className="text-xs font-semibold text-gray-900 dark:text-white">
        {chooserName} challenges everyone to {colourName}.
      </p>

      {canAnswer && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs text-gray-700 dark:text-gray-300">
            Put one card face down that claims {colourName}. If you hold a {colourName} card, you must use one.
          </p>
          <button
            type="button"
            onClick={onPutDown}
            disabled={busy || selectedAnswer === null}
            className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-gray-800 disabled:opacity-40 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100"
          >
            Put face down
          </button>
        </div>
      )}

      {!canAnswer && challenge.awaitingIds.length > 0 && (
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Waiting for {challenge.awaitingIds.map(nameOf).join(', ')} to put a card down.
        </p>
      )}

      {canReveal && toReveal.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">Reveal them one at a time</p>
          <div className="flex flex-wrap justify-center gap-2">
            {toReveal.map((playerId) => (
              <button
                key={playerId}
                type="button"
                onClick={() => onReveal(playerId)}
                disabled={busy}
                className="flex flex-col items-center gap-1 rounded-lg p-1 hover:-translate-y-0.5 disabled:opacity-40"
              >
                <UnoCardBack size="sm" />
                <span className="text-[11px] font-semibold text-gray-800 dark:text-gray-200">
                  Reveal {nameOf(playerId)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {challenge.reveals.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-3">
          {challenge.reveals.map((reveal) => (
            <motion.li
              key={reveal.playerId}
              initial={{ rotateY: 180, opacity: 0.4 }}
              animate={{ rotateY: 0, opacity: 1 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="flex w-24 flex-col items-center gap-1"
            >
              <UnoCardFace size="sm" {...liarsFaceOf(reveal.code)} />
              <span className="text-[11px] font-semibold text-gray-800 dark:text-gray-200">
                {reveal.playerId === viewerId ? 'You' : nameOf(reveal.playerId)}
              </span>
              <span className="text-[10px] text-gray-600 dark:text-gray-400">{REVEAL_TEXT[reveal.verdict]}</span>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  );
}
