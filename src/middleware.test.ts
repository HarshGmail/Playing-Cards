import { describe, it, expect, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.stubEnv('JWT_SECRET', 'middleware-test-secret');
const { middleware } = await import('./middleware');

function requestFor(path: string): NextRequest {
  return new NextRequest(new URL(path, 'http://localhost'));
}

describe('middleware public routes', () => {
  it('lets anonymous visitors reach the public community stats endpoint', async () => {
    const response = await middleware(requestFor('/api/stats/public'));
    expect(response.status).toBe(200);
  });

  it('still rejects anonymous calls to other API routes', async () => {
    const response = await middleware(requestFor('/api/matches'));
    expect(response.status).toBe(401);
  });
});
