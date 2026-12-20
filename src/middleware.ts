import { NextRequest, NextResponse } from 'next/server';
import { verifyJwt } from './lib/auth/jwt';
import { currentMoveNotice, destinationFor, MOVED_PAGE_PATH } from './lib/moved/moveNotice';

const AUTH_API_PREFIX = '/api/auth/';

function movedResponseFor(request: NextRequest): NextResponse | null {
  const { pathname, search } = request.nextUrl;
  const notice = currentMoveNotice(request.headers.get('host'));
  if (notice.kind !== 'closed' || pathname === MOVED_PAGE_PATH) return null;
  if (!pathname.startsWith('/api/')) {
    return NextResponse.rewrite(new URL(MOVED_PAGE_PATH, request.url));
  }
  if (pathname.startsWith(AUTH_API_PREFIX)) return null;
  return NextResponse.json(
    { error: 'MOVED', url: destinationFor(notice, `${pathname}${search}`) },
    { status: 410 }
  );
}

export async function middleware(request: NextRequest) {
  const movedResponse = movedResponseFor(request);
  if (movedResponse) return movedResponse;

  const token = request.cookies.get('auth')?.value;

  const publicAuthRoutes = [
    '/api/auth/login',
    '/api/auth/signup',
    '/api/auth/logout',
    '/api/auth/username-available',
    '/api/auth/recover/verify',
    '/api/auth/recover/reset',
    '/api/cron/game-time',
    '/api/health',
    '/api/leaderboard/public',
    '/api/stats/public',
    '/api/mcp',
  ];
  const isPublicRoute =
    request.nextUrl.pathname === '/' ||
    request.nextUrl.pathname === '/forgot-password' ||
    request.nextUrl.pathname === MOVED_PAGE_PATH ||
    publicAuthRoutes.includes(request.nextUrl.pathname) ||
    request.nextUrl.pathname.startsWith('/join/') ||
    // Game rules are readable without an account so the link can be shared with
    // a new player before they sign up.
    request.nextUrl.pathname === '/rules' ||
    request.nextUrl.pathname.startsWith('/rules/');

  if (isPublicRoute) {
    return NextResponse.next();
  }

  if (!token) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/', request.url));
  }

  const payload = await verifyJwt(token);
  if (!payload) {
    if (request.nextUrl.pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/', request.url));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-user-id', payload.userId);
  requestHeaders.set('x-user-email', payload.email);

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: ['/((?!_next|.*\\..*).*)'],
};
