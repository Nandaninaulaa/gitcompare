import { NextRequest } from 'next/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { compareUsers } from '@/services/comparison-service';
import { GET } from './route';

vi.mock('@/services/comparison-service', () => ({ compareUsers: vi.fn() }));
const service = vi.mocked(compareUsers);
const request = (query: string) => new NextRequest('http://localhost/api/github/compare?' + query);
beforeEach(() => { service.mockReset(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('GET /api/github/compare', () => {
  it('returns the service payload with shared caching', async () => {
    const payload = { marker: 'success' } as unknown as Awaited<ReturnType<typeof compareUsers>>;
    service.mockResolvedValue(payload);
    const response = await GET(request('userA=octocat&userB=hubot'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, s-maxage=300, stale-while-revalidate=60');
    expect(await response.json()).toEqual(payload);
    expect(service).toHaveBeenCalledWith('octocat', 'hubot');
  });
  it('rejects missing parameters without caching or calling GitHub', async () => {
    const response = await GET(request('userA=octocat'));
    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(service).not.toHaveBeenCalled();
  });
  it.each([['Not found', 404], ['Rate limited', 429], ['Unexpected failure', 500]] as const)('maps %s without caching', async (message, status) => {
    service.mockRejectedValue(new Error(message));
    const response = await GET(request('userA=octocat&userB=hubot'));
    expect(response.status).toBe(status);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: message });
  });
});
