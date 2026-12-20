export const DEFAULT_DESTINATION = '/dashboard';

export type AuthTab = 'login' | 'signup';

export type CardFace = 'front' | AuthTab;

const SIGNUP_TAB_PARAM = 'signup';

export function safeRedirect(path: string | null | undefined): string {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : DEFAULT_DESTINATION;
}

export function initialAuthTab(tabParam: string | null | undefined): AuthTab {
  return tabParam === SIGNUP_TAB_PARAM ? 'signup' : 'login';
}

export function initialCardFace(tabParam: string | null | undefined): CardFace {
  return tabParam ? initialAuthTab(tabParam) : 'front';
}
