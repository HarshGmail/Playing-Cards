'use client';

const TRACK_CLASS =
  'relative inline-block h-1.5 w-14 shrink-0 rounded-full bg-gray-200 dark:bg-gray-700';
const CENTRE_CLASS = 'absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gray-400 dark:bg-gray-500';
const MARKER_CLASS =
  'absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-blue-600 motion-safe:transition-[left] motion-safe:duration-300 dark:border-gray-800 dark:bg-blue-400';

interface LuckMeterProps {
  position: number;
  label: string;
  title: string;
}

function markerPercentOf(position: number): number {
  const fromLeftEdge = (position + 1) / 2;
  return fromLeftEdge * 100;
}

export default function LuckMeter({ position, label, title }: LuckMeterProps) {
  return (
    <span role="img" aria-label={label} title={title} className={TRACK_CLASS}>
      <span aria-hidden className={CENTRE_CLASS} />
      <span aria-hidden className={MARKER_CLASS} style={{ left: `${markerPercentOf(position)}%` }} />
    </span>
  );
}
