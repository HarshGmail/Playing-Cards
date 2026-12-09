'use client';

interface DemoOfferProps {
  gameName: string;
  busy: boolean;
  onStart: () => void;
  onSkip: () => void;
}

const BUTTON_BASE =
  'rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60';

export default function DemoOffer({ gameName, busy, onStart, onSkip }: DemoOfferProps) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-center dark:border-amber-800 dark:bg-amber-900/30">
      <p className="text-sm font-semibold text-gray-900 dark:text-white">
        New to {gameName}? Play a demo round first
      </p>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">
        A scripted deal walks everyone through the rules. Nothing from it is scored.
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={onStart}
          disabled={busy}
          className={`${BUTTON_BASE} bg-blue-600 text-white hover:bg-blue-700`}
        >
          Start demo
        </button>
        <button
          type="button"
          onClick={onSkip}
          disabled={busy}
          className={`${BUTTON_BASE} border border-gray-300 text-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700`}
        >
          Skip
        </button>
      </div>
    </div>
  );
}
