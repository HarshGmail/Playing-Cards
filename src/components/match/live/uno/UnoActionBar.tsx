'use client';

const BUTTON_BASE = 'rounded-xl px-4 py-2.5 text-sm font-semibold shadow transition disabled:cursor-not-allowed disabled:opacity-40';

const UNO_BUTTON_IDLE =
  'px-1.5 py-1 text-[11px] font-medium text-gray-400 underline decoration-dotted underline-offset-2 hover:text-gray-700 dark:text-gray-500 dark:hover:text-gray-200';
const UNO_BUTTON_ARMED =
  'px-1.5 py-1 text-[11px] font-semibold text-amber-700 underline decoration-dotted underline-offset-2 dark:text-amber-300';

const CAUGHT_BUTTON =
  'px-1.5 py-1 text-[11px] font-medium text-gray-500 underline decoration-dotted underline-offset-2 hover:text-gray-800 disabled:opacity-40 dark:text-gray-400 dark:hover:text-white';

interface UnoActionBarProps {
  busy: boolean;
  canDraw: boolean;
  drawLabel: string;
  canPass: boolean;
  canChallenge: boolean;
  canCatch: boolean;
  showUno: boolean;
  unoArmed: boolean;
  playEnabled: boolean;
  onPlay: () => void;
  onDraw: () => void;
  onPass: () => void;
  onChallenge: () => void;
  onCatch: () => void;
  onToggleUno: () => void;
}

export default function UnoActionBar({
  busy,
  canDraw,
  drawLabel,
  canPass,
  canChallenge,
  canCatch,
  showUno,
  unoArmed,
  playEnabled,
  onPlay,
  onDraw,
  onPass,
  onChallenge,
  onCatch,
  onToggleUno,
}: UnoActionBarProps) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
      {canDraw && (
        <button
          type="button"
          onClick={onDraw}
          disabled={busy}
          className={`${BUTTON_BASE} border border-gray-300 text-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700`}
        >
          {drawLabel}
        </button>
      )}
      {canPass && (
        <button
          type="button"
          onClick={onPass}
          disabled={busy}
          className={`${BUTTON_BASE} border border-gray-300 text-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700`}
        >
          Pass
        </button>
      )}
      {canChallenge && (
        <button
          type="button"
          onClick={onChallenge}
          disabled={busy}
          className={`${BUTTON_BASE} bg-red-600 text-white hover:bg-red-700`}
        >
          Challenge
        </button>
      )}
      {showUno && (
        <button
          type="button"
          onClick={onToggleUno}
          aria-pressed={unoArmed}
          className={unoArmed ? UNO_BUTTON_ARMED : UNO_BUTTON_IDLE}
        >
          UNO
        </button>
      )}
      <button
        type="button"
        onClick={onPlay}
        disabled={busy || !playEnabled}
        className={`${BUTTON_BASE} bg-gray-900 text-white hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100`}
      >
        Play
      </button>
      {canCatch && (
        <button type="button" onClick={onCatch} disabled={busy} className={CAUGHT_BUTTON}>
          Caught!
        </button>
      )}
    </div>
  );
}
