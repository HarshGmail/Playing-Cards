'use client';

import { Lightbulb } from 'lucide-react';
import type { LiveCoachCardView } from '@/lib/live/engine';

interface DemoCoachProps {
  card: LiveCoachCardView;
  busy: boolean;
  canAdvance: boolean;
  canLeave: boolean;
  onAdvance: (stepId: string) => void;
  onLeave: () => void;
}

const BUTTON_BASE = 'rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60';

export default function DemoCoach({
  card,
  busy,
  canAdvance,
  canLeave,
  onAdvance,
  onLeave,
}: DemoCoachProps) {
  const isLastStep = card.stepNumber === card.totalSteps;
  return (
    <section
      aria-label="Demo coach"
      className="mb-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-left dark:border-sky-800 dark:bg-sky-900/30"
    >
      <div className="flex items-start gap-3">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            Demo {card.stepNumber} of {card.totalSteps}
          </p>
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{card.title}</p>
          <p className="mt-0.5 text-sm text-gray-700 dark:text-gray-300">{card.body}</p>
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-2">
        {canLeave && (
          <button
            type="button"
            onClick={onLeave}
            className={`${BUTTON_BASE} text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white`}
          >
            Leave demo
          </button>
        )}
        {canAdvance && (
          <button
            type="button"
            onClick={() => onAdvance(card.id)}
            disabled={busy}
            className={`${BUTTON_BASE} bg-sky-600 text-white hover:bg-sky-700`}
          >
            {isLastStep ? 'Got it' : 'Next'}
          </button>
        )}
      </div>
    </section>
  );
}
