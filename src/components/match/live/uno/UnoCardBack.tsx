'use client';

import { useId, type CSSProperties } from 'react';
import { UNO_CARD_SIZE_CLASSES, type UnoCardSize } from './unoCardSize';

const CARD_BODY_CLASSES =
  'bg-gradient-to-b from-zinc-800 via-zinc-900 to-black shadow-md ring-1 ring-black/70';
const VIEWBOX = '0 0 100 140';
const OVAL_TRANSFORM = 'rotate(-24 50 70)';
const FRAME_RECT = { x: 7, y: 7, width: 86, height: 126, radius: 7 };
const RIM_ELLIPSE = { cx: 50, cy: 70, rx: 40, ry: 28 };
const FACE_ELLIPSE = { cx: 50, cy: 70, rx: 35, ry: 23 };
const HIGHLIGHT_ELLIPSE = { cx: 47, cy: 61, rx: 22, ry: 9 };
const FRAME_STROKE_WIDTH = 2;
const FRAME_STROKE_OPACITY = 0.35;
const RIM_COLOUR = '#fde047';
const FACE_TOP_COLOUR = '#ef4444';
const FACE_BOTTOM_COLOUR = '#b91c1c';

interface UnoCardBackProps {
  size?: UnoCardSize;
  className?: string;
  style?: CSSProperties;
}

export default function UnoCardBack({ size = 'md', className = '', style }: UnoCardBackProps) {
  const idPrefix = `uno-back-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const faceGradientId = `${idPrefix}-face`;
  const highlightGradientId = `${idPrefix}-highlight`;
  return (
    <div
      aria-hidden
      style={style}
      className={`${UNO_CARD_SIZE_CLASSES[size]} ${CARD_BODY_CLASSES} relative overflow-hidden ${className}`}
    >
      <svg viewBox={VIEWBOX} className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id={faceGradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={FACE_TOP_COLOUR} />
            <stop offset="1" stopColor={FACE_BOTTOM_COLOUR} />
          </linearGradient>
          <radialGradient id={highlightGradientId}>
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect
          x={FRAME_RECT.x}
          y={FRAME_RECT.y}
          width={FRAME_RECT.width}
          height={FRAME_RECT.height}
          rx={FRAME_RECT.radius}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={FRAME_STROKE_OPACITY}
          strokeWidth={FRAME_STROKE_WIDTH}
        />
        <g transform={OVAL_TRANSFORM}>
          <ellipse {...RIM_ELLIPSE} fill={RIM_COLOUR} />
          <ellipse {...FACE_ELLIPSE} fill={`url(#${faceGradientId})`} />
          <ellipse {...HIGHLIGHT_ELLIPSE} fill={`url(#${highlightGradientId})`} />
        </g>
      </svg>
    </div>
  );
}
