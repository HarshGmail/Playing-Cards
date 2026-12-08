'use client';

import { useRef, type ReactNode } from 'react';
import { useElementHeight } from '@/components/match/useElementHeight';

const FILL_FRAME_CLASS = 'flex min-h-0 flex-1 flex-col';

interface FittedChartProps {
  fillHeight: boolean;
  fallbackHeight?: number;
  children: (chartHeight: number | undefined) => ReactNode;
}

export default function FittedChart({ fillHeight, fallbackHeight, children }: FittedChartProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const fittedHeight = useElementHeight(frameRef, fillHeight);

  if (!fillHeight) return <>{children(fallbackHeight)}</>;

  return (
    <div ref={frameRef} className={FILL_FRAME_CLASS}>
      {children(fittedHeight)}
    </div>
  );
}
