'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

export function useElementHeight<T extends HTMLElement>(
  ref: RefObject<T>,
  enabled: boolean
): number | undefined {
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const measure = () => setHeight(Math.floor(element.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled, ref]);

  return enabled ? height : undefined;
}
