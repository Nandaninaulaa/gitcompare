import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getCachedProfile,
  getProfileCacheKey,
  setCachedProfile,
} from './profile-cache';

const originalFetch = globalThis.fetch;
const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;
const originalGitHubToken = process.env.GITHUB_TOKEN;

afterEach(() => {
    vi.restoreAllMocks();
  globalThis.fetch = originalFetch;

  if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
  else process.env.UPSTASH_REDIS_REST_URL = originalUrl;

  if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
  else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;

  if (originalGitHubToken === undefined) delete process.env.GITHUB_TOKEN;
  else process.env.GITHUB_TOKEN = originalGitHubToken;
});

describe('profile cache', () => {
  it('creates normalized, versioned cache keys', () => {
    delete process.env.GITHUB_TOKEN;

    expect(getProfileCacheKey('  DivyaDev  ')).toBe(
      'gitcompare:profile:v2:anonymous:divyadev'
    );
  });

  it('uses a separate key scope when GitHub token is configured', () => {
    process.env.GITHUB_TOKEN = 'test-token';

    expect(getProfileCacheKey('DivyaDev')).toBe(
      'gitcompare:profile:v2:authenticated:divyadev'
    );
  });

  it('returns null when Redis is not configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('reads and parses a cached profile', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya', score: 100 };

    globalThis.fetch = async (url, options) => {
      expect(url).toBe('https://redis.example.com');
      expect(options?.method).toBe('POST');
      expect(options?.headers).toEqual({
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      });
      expect(JSON.parse(String(options?.body))).toEqual(['GET', 'test-key']);

      return Response.json({ result: JSON.stringify(profile) });
    };

    expect(await getCachedProfile('test-key')).toEqual(profile);
  });

  it('returns null when cached JSON is invalid', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => Response.json({ result: 'invalid-json' });

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('stores profiles with a five-minute TTL', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    const profile = { username: 'divya' };

    globalThis.fetch = async (_url, options) => {
      expect(JSON.parse(String(options?.body))).toEqual([
        'SET',
        'test-key',
        JSON.stringify(profile),
        'EX',
        '300',
      ]);

      return Response.json({ result: 'OK' });
    };

    await expect(setCachedProfile('test-key', profile)).resolves.toBeUndefined();
  });

  it('does not throw when Redis is unavailable', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    globalThis.fetch = async () => {
      throw new Error('Redis unavailable');
    };

    expect(await getCachedProfile('test-key')).toBeNull();
    await expect(
      setCachedProfile('test-key', { username: 'divya' })
    ).resolves.toBeUndefined();
  });

  it('returns null when Redis responds with a JSON null body', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    globalThis.fetch = async () => Response.json(null);

    expect(await getCachedProfile('test-key')).toBeNull();
  });

  it('passes an abort signal and falls back to null on timeout', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    globalThis.fetch = async (_url, options) => {
      expect(options?.signal).toBeInstanceOf(AbortSignal);
      throw new DOMException('The operation timed out.', 'TimeoutError');
    };

    expect(await getCachedProfile('test-key')).toBeNull();
    await expect(
      setCachedProfile('test-key', { username: 'divya' })
    ).resolves.toBeUndefined();
  });
});
