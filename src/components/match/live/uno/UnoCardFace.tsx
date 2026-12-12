'use client';

import type { CSSProperties, ReactNode } from 'react';
import { ArrowLeftRight, Ban, Dices, Layers, Palette, RefreshCw, Users } from 'lucide-react';
import {
  parseUnoCard,
  UNO_PALETTES,
  type UnoCard,
  type UnoCardKind,
  type UnoColour,
} from '@/lib/live/uno/core/cards';
import type { UnoSide } from '@/lib/live/uno/core/faces';
import { COLOUR_FILL_CLASSES } from './unoColourClasses';
import { frameShadowClass, type UnoCardFrame } from './unoCardFrame';
import { unoCardLabel } from './unoCopy';
import { UNO_CARD_SIZE_CLASSES, type UnoCardSize } from './unoCardSize';

const INK_CLASSES: Record<UnoColour, string> = {
  red: 'text-red-600',
  yellow: 'text-yellow-600',
  green: 'text-green-700',
  blue: 'text-blue-700',
  pink: 'text-pink-600',
  teal: 'text-teal-700',
  orange: 'text-orange-600',
  purple: 'text-purple-700',
};

const WILD_INK_CLASS = 'text-gray-900';

const FRAME_CLASSES: Record<UnoCardFrame, string> = {
  black: 'bg-black ring-black/20',
  white: 'bg-[#f7f2e7] ring-1 ring-stone-300/90 dark:ring-stone-100/30',
};

const FILL_INSET_CLASSES: Record<UnoCardFrame, string> = {
  black: 'absolute inset-0',
  white: 'absolute inset-x-[6%] inset-y-[4.3%] rounded-[0.3rem] ring-1 ring-inset ring-black/10',
};

const CENTRE_TEXT_CLASSES: Record<UnoCardSize, string> = {
  xs: 'text-[10px]',
  sm: 'text-lg',
  md: 'text-2xl',
  hand: 'text-2xl sm:text-3xl',
};

const CORNER_TEXT_CLASSES: Record<UnoCardSize, string> = {
  xs: 'text-[7px]',
  sm: 'text-[10px]',
  md: 'text-xs',
  hand: 'text-xs sm:text-sm',
};

const SYMBOL_ICON_CLASS = 'h-[55%] w-[55%]';
const CORNER_ICON_CLASS = 'h-[70%] w-[70%]';
const LIAR_MARK_CLASS = 'absolute h-[18%] w-[18%] rounded-full bg-white shadow-sm';

export interface UnoFace {
  code: string;
  liar?: boolean;
  centre?: string;
  label?: string;
}

interface UnoCardFaceProps extends Omit<UnoFace, 'code'> {
  code: string;
  size?: UnoCardSize;
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  frame?: UnoCardFrame;
  side?: UnoSide;
  className?: string;
  style?: CSSProperties;
}

const DRAW_SYMBOLS: Partial<Record<UnoCardKind, string>> = {
  'draw-one': '+1',
  'draw-two': '+2',
  'wild-draw-two': '+2',
  'draw-four': '+4',
  'wild-draw-four': '+4',
  'wild-reverse-draw-four': '+4',
  'draw-five': '+5',
  'wild-draw-six': '+6',
  'wild-draw-ten': '+10',
};

const ICON_SYMBOLS: Partial<Record<UnoCardKind, typeof Ban>> = {
  reverse: ArrowLeftRight,
  skip: Ban,
  'discard-all': Layers,
  'skip-everyone': Users,
  flip: RefreshCw,
  'wild-draw-color': Palette,
  'wild-color-roulette': Dices,
};

function symbolFor(card: UnoCard, iconClass: string): ReactNode {
  if (card.kind === 'number') return String(card.value);
  const drawSymbol = DRAW_SYMBOLS[card.kind];
  if (drawSymbol) return drawSymbol;
  const Icon = ICON_SYMBOLS[card.kind];
  return Icon ? <Icon className={iconClass} aria-hidden /> : null;
}

function WildQuadrants({ side, fillClass }: { side: UnoSide; fillClass: string }) {
  return (
    <div className={`${fillClass} grid grid-cols-2 grid-rows-2`}>
      {UNO_PALETTES[side].map((colour) => (
        <div key={colour} className={COLOUR_FILL_CLASSES[colour]} />
      ))}
    </div>
  );
}

export default function UnoCardFace({
  code,
  size = 'md',
  selected = false,
  playable = false,
  dimmed = false,
  frame = 'black',
  side = 'light',
  className = '',
  style,
  liar = false,
  centre,
  label,
}: UnoCardFaceProps) {
  const card = parseUnoCard(code);
  if (!card) return null;
  const ink = card.colour ? INK_CLASSES[card.colour] : WILD_INK_CLASS;
  const cornerInk = card.colour === 'yellow' ? WILD_INK_CLASS : 'text-white';
  const ring = selected
    ? 'ring-4 ring-amber-400 dark:ring-amber-300'
    : playable
      ? 'ring-2 ring-sky-400 dark:ring-sky-300'
      : '';
  return (
    <div
      role="img"
      aria-label={label ?? unoCardLabel(code)}
      style={style}
      className={`${UNO_CARD_SIZE_CLASSES[size]} relative select-none overflow-hidden ring-1 transition-opacity ${frameShadowClass(frame, card.colour)} ${FRAME_CLASSES[frame]} ${ring} ${dimmed ? 'opacity-50' : ''} ${className}`}
    >
      {card.colour ? (
        <div className={`${FILL_INSET_CLASSES[frame]} ${COLOUR_FILL_CLASSES[card.colour]}`} />
      ) : (
        <WildQuadrants side={side} fillClass={FILL_INSET_CLASSES[frame]} />
      )}
      <div className="absolute inset-x-[10%] inset-y-[16%] -rotate-[24deg] rounded-[50%] bg-white/95" />
      <span
        className={`absolute inset-0 flex items-center justify-center font-black ${CENTRE_TEXT_CLASSES[size]} ${ink}`}
      >
        {centre ?? symbolFor(card, SYMBOL_ICON_CLASS)}
      </span>
      {liar && (
        <>
          <span className={`${LIAR_MARK_CLASS} left-[8%] top-[24%]`} aria-hidden />
          <span className={`${LIAR_MARK_CLASS} bottom-[24%] right-[8%]`} aria-hidden />
        </>
      )}
      {card.kind !== 'wild' && (
        <>
          <span
            className={`absolute left-[7%] top-[5%] font-black leading-none ${CORNER_TEXT_CLASSES[size]} ${cornerInk}`}
          >
            {symbolFor(card, CORNER_ICON_CLASS)}
          </span>
          <span
            className={`absolute bottom-[5%] right-[7%] rotate-180 font-black leading-none ${CORNER_TEXT_CLASSES[size]} ${cornerInk}`}
          >
            {symbolFor(card, CORNER_ICON_CLASS)}
          </span>
        </>
      )}
    </div>
  );
}
