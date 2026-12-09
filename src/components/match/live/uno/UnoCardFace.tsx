'use client';

import { ArrowLeftRight, Ban, Dices, Layers, Users } from 'lucide-react';
import { parseUnoCard, type UnoCard, type UnoCardKind, type UnoColour } from '@/lib/live/uno/core/cards';
import { unoCardLabel } from './unoCopy';
import { UNO_CARD_SIZE_CLASSES, type UnoCardSize } from './unoCardSize';

const FACE_CLASSES: Record<UnoColour, string> = {
  red: 'bg-red-600',
  yellow: 'bg-yellow-400',
  green: 'bg-green-600',
  blue: 'bg-blue-600',
};

const INK_CLASSES: Record<UnoColour, string> = {
  red: 'text-red-600',
  yellow: 'text-yellow-600',
  green: 'text-green-700',
  blue: 'text-blue-700',
};

const CORNER_INK_CLASSES: Record<UnoColour, string> = {
  red: 'text-white',
  yellow: 'text-gray-900',
  green: 'text-white',
  blue: 'text-white',
};

const WILD_INK_CLASS = 'text-gray-900';

const WILD_QUADRANT_ORDER: UnoColour[] = ['red', 'yellow', 'green', 'blue'];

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
  className?: string;
}

const DRAW_SYMBOLS: Partial<Record<UnoCardKind, string>> = {
  'draw-two': '+2',
  'draw-four': '+4',
  'wild-draw-four': '+4',
  'wild-reverse-draw-four': '+4',
  'wild-draw-six': '+6',
  'wild-draw-ten': '+10',
};

const ICON_SYMBOLS: Partial<Record<UnoCardKind, typeof Ban>> = {
  reverse: ArrowLeftRight,
  skip: Ban,
  'discard-all': Layers,
  'skip-everyone': Users,
  'wild-color-roulette': Dices,
};
const LIAR_MARK_CLASS = 'absolute h-[18%] w-[18%] rounded-full bg-white shadow-sm';

function symbolFor(card: UnoCard) {
  if (card.kind === 'number') return String(card.value);
  const drawSymbol = DRAW_SYMBOLS[card.kind];
  if (drawSymbol) return drawSymbol;
  const Icon = ICON_SYMBOLS[card.kind];
  return Icon ? <Icon className={SYMBOL_ICON_CLASS} aria-hidden /> : null;
}

function cornerSymbolFor(card: UnoCard) {
  if (card.kind === 'reverse') return <ArrowLeftRight className="h-[70%] w-[70%]" aria-hidden />;
  if (card.kind === 'skip') return <Ban className="h-[70%] w-[70%]" aria-hidden />;
  return symbolFor(card);
}

function WildQuadrants() {
  return (
    <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
      {WILD_QUADRANT_ORDER.map((colour) => (
        <div key={colour} className={FACE_CLASSES[colour]} />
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
  className = '',
  liar = false,
  centre,
  label,
}: UnoCardFaceProps) {
  const card = parseUnoCard(code);
  if (!card) return null;
  const ink = card.colour ? INK_CLASSES[card.colour] : WILD_INK_CLASS;
  const cornerInk = card.colour ? CORNER_INK_CLASSES[card.colour] : 'text-white';
  const ring = selected
    ? 'ring-4 ring-amber-400 dark:ring-amber-300'
    : playable
      ? 'ring-2 ring-sky-400 dark:ring-sky-300'
      : '';
  return (
    <div
      role="img"
      aria-label={label ?? unoCardLabel(code)}
      className={`${UNO_CARD_SIZE_CLASSES[size]} relative select-none overflow-hidden bg-black shadow-md ring-1 ring-black/20 transition-opacity ${ring} ${dimmed ? 'opacity-50' : ''} ${className}`}
    >
      {card.colour ? (
        <div className={`absolute inset-0 ${FACE_CLASSES[card.colour]}`} />
      ) : (
        <WildQuadrants />
      )}
      <div className="absolute inset-x-[10%] inset-y-[16%] -rotate-[24deg] rounded-[50%] bg-white/95" />
      <span
        className={`absolute inset-0 flex items-center justify-center font-black ${CENTRE_TEXT_CLASSES[size]} ${ink}`}
      >
        {centre ?? symbolFor(card)}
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
            {cornerSymbolFor(card)}
          </span>
          <span
            className={`absolute bottom-[5%] right-[7%] rotate-180 font-black leading-none ${CORNER_TEXT_CLASSES[size]} ${cornerInk}`}
          >
            {cornerSymbolFor(card)}
          </span>
        </>
      )}
    </div>
  );
}
