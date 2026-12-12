import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const countDocuments = vi.fn();
const insertOne = vi.fn();

vi.mock('@/lib/auth/jwt', () => ({ verifyJwt: async () => null }));
vi.mock('@/lib/db/collections', () => ({
  getFeedback: async () => ({ countDocuments, insertOne }),
}));
vi.mock('@/lib/logger', () => ({
  logApiRequest: vi.fn(),
  logApiResponse: vi.fn(),
  logError: vi.fn(),
}));

const { POST } = await import('./route');

const USER_ID = '665f1c2b9d1e4a0012345678';

function feedbackRequest(body: unknown, userId: string | null = USER_ID): NextRequest {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (userId) headers['x-user-id'] = userId;
  return new NextRequest('https://app.test/api/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

const validBody = { category: 'bug', message: '  The timer freezes  ', page: '/matches/abc' };

describe('POST /api/feedback', () => {
  beforeEach(() => {
    countDocuments.mockReset();
    insertOne.mockReset();
    countDocuments.mockResolvedValue(0);
    insertOne.mockResolvedValue({ acknowledged: true });
  });

  it('answers 401 when the caller is not signed in', async () => {
    const response = await POST(feedbackRequest(validBody, null));
    expect(response.status).toBe(401);
    expect(insertOne).not.toHaveBeenCalled();
  });

  it('answers 400 for an invalid body and stores nothing', async () => {
    const response = await POST(feedbackRequest({ category: 'praise', message: 'hi' }));
    expect(response.status).toBe(400);
    expect(insertOne).not.toHaveBeenCalled();
  });

  it('answers 400 for an empty message', async () => {
    const response = await POST(feedbackRequest({ category: 'idea', message: '   ' }));
    expect(response.status).toBe(400);
    expect(insertOne).not.toHaveBeenCalled();
  });

  it('answers 429 once the user has reached the daily limit', async () => {
    countDocuments.mockResolvedValue(5);
    const response = await POST(feedbackRequest(validBody));
    expect(response.status).toBe(429);
    expect((await response.json()).error).toMatch(/per day/);
    expect(insertOne).not.toHaveBeenCalled();
  });

  it('counts only this user submissions from the last 24 hours', async () => {
    const windowMs = 24 * 60 * 60 * 1000;
    const before = Date.now();
    await POST(feedbackRequest(validBody));
    const after = Date.now();
    const [filter] = countDocuments.mock.calls[0];
    expect(filter.userId).toBe(USER_ID);
    const since = (filter.createdAt.$gte as Date).getTime();
    expect(since).toBeGreaterThanOrEqual(before - windowMs);
    expect(since).toBeLessThanOrEqual(after - windowMs);
  });

  it('stores a trimmed valid submission and answers ok', async () => {
    const response = await POST(feedbackRequest(validBody));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(insertOne).toHaveBeenCalledWith({
      userId: USER_ID,
      category: 'bug',
      message: 'The timer freezes',
      page: '/matches/abc',
      createdAt: expect.any(Date),
    });
  });

  it('stores a null page when none is sent', async () => {
    const response = await POST(feedbackRequest({ category: 'other', message: 'Thanks!' }));
    expect(response.status).toBe(200);
    expect(insertOne).toHaveBeenCalledWith(expect.objectContaining({ page: null }));
  });

  it('answers 500 when the database fails', async () => {
    countDocuments.mockRejectedValue(new Error('db down'));
    const response = await POST(feedbackRequest(validBody));
    expect(response.status).toBe(500);
  });
});
