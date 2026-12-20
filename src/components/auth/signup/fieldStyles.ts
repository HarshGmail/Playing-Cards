const INPUT_BASE_CLASSES =
  'w-full px-4 text-base border border-gray-300 dark:border-gray-700 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 disabled:opacity-60 aria-[invalid=true]:border-red-400 dark:aria-[invalid=true]:border-red-500';

export const INPUT_CLASS = `${INPUT_BASE_CLASSES} py-3`;

export const COMPACT_INPUT_CLASS = `${INPUT_BASE_CLASSES} py-2.5`;

export function inputClass(compact: boolean): string {
  return compact ? COMPACT_INPUT_CLASS : INPUT_CLASS;
}

export function fieldStackClass(compact: boolean): string {
  return compact ? 'space-y-2' : 'space-y-3';
}

export const LABEL_CLASS = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

export const HINT_CLASS = 'mt-1 text-xs text-gray-500 dark:text-gray-400';

export const ERROR_CLASS = 'mt-1 text-xs font-medium text-red-600 dark:text-red-400';

export const SUCCESS_CLASS = 'mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400';
