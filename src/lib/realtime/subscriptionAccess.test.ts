import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadViewableMatch } from '@/lib/api/viewableMatch';
import { authorizeMatchSubscription } from './subscriptionAccess';

vi.mock('@/lib/api/viewableMatch', () => ({
  loadViewableMatch: vi.fn(),
}));

describe('match subscription authorization', () => {
  beforeEach(() => {
    vi.mocked(loadViewableMatch).mockReset();
  });

  it('allows a viewer the match access check accepts', async () => {
    vi.mocked(loadViewableMatch).mockResolvedValue({ status: 'ok', match: {} as never });
    await expect(authorizeMatchSubscription('m1', 'u1')).resolves.toBe(true);
  });

  it('refuses a match the user cannot view', async () => {
    vi.mocked(loadViewableMatch).mockResolvedValue({ status: 'forbidden' });
    await expect(authorizeMatchSubscription('m1', 'stranger')).resolves.toBe(false);
  });

  it('refuses a match that does not exist', async () => {
    vi.mocked(loadViewableMatch).mockResolvedValue({ status: 'not-found' });
    await expect(authorizeMatchSubscription('missing', 'u1')).resolves.toBe(false);
  });

  it('asks the shared match access check about the requested match and user', async () => {
    vi.mocked(loadViewableMatch).mockResolvedValue({ status: 'forbidden' });
    await authorizeMatchSubscription('m1', 'u1');
    expect(loadViewableMatch).toHaveBeenCalledWith('m1', 'u1');
  });
});
