import { afterEach, describe, expect, it } from 'vitest';

import {
  GITHUB_REQUEST_TIMEOUT_MS,
  fetchGitHubWithTimeout,
  getRateLimitError,
} from './github-request';

const NOW = Date.parse('2026-12-19T00:00:00.000Z');
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('getRateLimitError', () => {
  it('maps 429 with retry-after seconds to a reset time', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': '60' }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:01:00.000Z'
    );
  });

  it('maps 429 with x-ratelimit-reset to a reset time', () => {
    const reset = String(NOW / 1000 + 300);
    const error = getRateLimitError(
      429,
      new Headers({ 'x-ratelimit-reset': reset }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:05:00.000Z'
    );
  });

  it('prefers retry-after over x-ratelimit-reset', () => {
    const error = getRateLimitError(
      429,
      new Headers({
        'retry-after': '30',
        'x-ratelimit-reset': String(NOW / 1000 + 3600),
      }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:00:30.000Z'
    );
  });

  it('accepts an HTTP-date retry-after', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': 'Sat, 19 Dec 2026 00:02:00 GMT' }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:02:00.000Z'
    );
  });

  it('still reports a 429 with no timing headers', () => {
    const error = getRateLimitError(429, new Headers(), NOW);
    expect(error?.message).toBe('Rate limited. Resets at unknown');
  });

  it('ignores malformed timing headers instead of printing Invalid Date', () => {
    const error = getRateLimitError(
      429,
      new Headers({ 'retry-after': 'soon', 'x-ratelimit-reset': 'never' }),
      NOW
    );
    expect(error?.message).toBe('Rate limited. Resets at unknown');
  });

  it('treats 403 with no quota remaining as a primary rate limit', () => {
    const error = getRateLimitError(
      403,
      new Headers({
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(NOW / 1000 + 120),
      }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:02:00.000Z'
    );
  });

  it('treats 403 with retry-after as a secondary rate limit', () => {
    const error = getRateLimitError(
      403,
      new Headers({ 'retry-after': '45', 'x-ratelimit-remaining': '59' }),
      NOW
    );
    expect(error?.message).toBe(
      'Rate limited. Resets at 2026-12-19T00:00:45.000Z'
    );
  });

  it('leaves a plain 403 forbidden alone', () => {
    const error = getRateLimitError(
      403,
      new Headers({ 'x-ratelimit-remaining': '59' }),
      NOW
    );
    expect(error).toBeNull();
  });

  it('does not throw on absurd timing headers', () => {
    // Both overflow Date; must come back as unknown, not a RangeError
    // from toISOString().
    const error = getRateLimitError(
      429,
      new Headers({
        'retry-after': '99999999999999999999',
        'x-ratelimit-reset': '99999999999999999999',
      }),
      NOW
    );
    expect(error?.message).toBe('Rate limited. Resets at unknown');
  });

  it('rejects non-integer retry-after values', () => {
    for (const value of ['1e3', '0x10', '60.5', '-5']) {
      const error = getRateLimitError(
        429,
        new Headers({ 'retry-after': value }),
        NOW
      );
      expect(error?.message, value).toBe('Rate limited. Resets at unknown');
    }
  });

  it('ignores other error statuses', () => {
    expect(getRateLimitError(404, new Headers(), NOW)).toBeNull();
    expect(
      getRateLimitError(500, new Headers({ 'retry-after': '5' }), NOW)
    ).toBeNull();
  });
});

describe('fetchGitHubWithTimeout', () => {
  it('passes an abort signal and the caller options through', async () => {
    let seenInit: RequestInit | undefined;
    globalThis.fetch = async (_url, init) => {
      seenInit = init;
      return new Response('{}', { status: 200 });
    };

    const res = await fetchGitHubWithTimeout('https://api.github.com/users/x', {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });

    expect(res.status).toBe(200);
    expect(seenInit?.signal).toBeInstanceOf(AbortSignal);
    expect(seenInit?.headers).toEqual({
      Accept: 'application/vnd.github.v3+json',
    });
    expect(GITHUB_REQUEST_TIMEOUT_MS).toBe(10_000);
  });

  it('turns an upstream stall into a clear timeout error', async () => {
    globalThis.fetch = (_url, init) => {
      const signal = init?.signal;
      if (!signal) return Promise.reject(new Error('missing abort signal'));
      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
      });
    };

    // AbortSignal.timeout() uses an unref'd timer in Node, so keep the event
    // loop alive until the mock fetch rejects.
    const keepAlive = setTimeout(() => {}, 250);
    try {
      await expect(
        fetchGitHubWithTimeout('https://api.github.com/users/x', {}, 20)
      ).rejects.toThrow(/GitHub API request timed out after 0\.02s/);
    } finally {
      clearTimeout(keepAlive);
    }
  });

  it('keeps a caller abort as an abort, not a timeout', async () => {
    globalThis.fetch = (_url, init) => {
      const signal = init?.signal;
      if (!signal) return Promise.reject(new Error('missing abort signal'));
      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason));
      });
    };

    const caller = new AbortController();
    const pending = fetchGitHubWithTimeout(
      'https://api.github.com/users/x',
      { signal: caller.signal },
      60_000
    );
    caller.abort();
    let caught: unknown;
    try {
      await pending;
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ name: 'AbortError' });
    expect((caught as Error).message).not.toMatch(/timed out/);
  });

  it('rethrows non-timeout network errors unchanged', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('fetch failed');
    };

    await expect(
      fetchGitHubWithTimeout('https://api.github.com/users/x')
    ).rejects.toThrow(/fetch failed/);
  });
});
