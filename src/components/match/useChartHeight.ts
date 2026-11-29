'use client';

import { useEffect, useState } from 'react';

const FULLSCREEN_CHART_HEIGHT = 520;
const LAPTOP_MIN_WIDTH = 1024;
const VIEWPORT_SHARE = 0.3;
const MIN_LAPTOP_HEIGHT = 200;
const MAX_LAPTOP_HEIGHT = 320;

function laptopChartHeight(): number | undefined {
  if (window.innerWidth < LAPTOP_MIN_WIDTH) return undefined;
  const fitted = Math.round(window.innerHeight * VIEWPORT_SHARE);
  return Math.min(MAX_LAPTOP_HEIGHT, Math.max(MIN_LAPTOP_HEIGHT, fitted));
}

export function useChartHeight(fullscreen: boolean): number | undefined {
  const [height, setHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (fullscreen) return;
    const measure = () => setHeight(laptopChartHeight());
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [fullscreen]);

  return fullscreen ? FULLSCREEN_CHART_HEIGHT : height;
}
