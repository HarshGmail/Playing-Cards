export type UnoCardSize = 'xs' | 'sm' | 'md' | 'hand';

export const UNO_CARD_SIZE_CLASSES: Record<UnoCardSize, string> = {
  xs: 'h-8 w-[1.35rem] rounded-[3px]',
  sm: 'h-14 w-10 rounded-md',
  md: 'h-[4.5rem] w-[3.25rem] rounded-lg',
  hand: 'h-[4.75rem] w-[3.4rem] rounded-lg sm:h-24 sm:w-[4.25rem]',
};
