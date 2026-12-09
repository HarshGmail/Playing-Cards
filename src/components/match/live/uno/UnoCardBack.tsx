'use client';

import type { CSSProperties } from 'react';
import { UNO_CARD_SIZE_CLASSES, type UnoCardSize } from './unoCardSize';

const OVAL_CLASSES =
  'absolute left-1/2 top-1/2 h-[58%] w-[84%] -translate-x-1/2 -translate-y-1/2 -rotate-[24deg] rounded-[50%] bg-red-600 ring-[3px] ring-yellow-300';

interface UnoCardBackProps {
  size?: UnoCardSize;
  className?: string;
  style?: CSSProperties;
}

export default function UnoCardBack({ size = 'md', className = '', style }: UnoCardBackProps) {
  return (
    <div
      aria-hidden
      style={style}
      className={`${UNO_CARD_SIZE_CLASSES[size]} relative overflow-hidden bg-black shadow-md ring-1 ring-black/60 ${className}`}
    >
      <div className="absolute inset-[4%] rounded-[inherit] border-2 border-white" />
      <div className={OVAL_CLASSES} />
    </div>
  );
}
