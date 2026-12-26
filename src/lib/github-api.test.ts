import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getRepoContributors,
  getRepoDetails,
  getRepoLanguages,
  getUser,
  getUserRepos,
} from './github-api';
import { makeRepo, makeUser } from '@/test/factories';

const originalToken = process.env.GITHUB_TOKEN;

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('github-api REST client (#77)', () => {
  beforeEach(() => {
    delete process.env.GITHUB_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  });

  it('sends Authorization header when GITHUB_TOKEN is set and URL-encodes usernames', async () => {
    process.env.GITHUB_TOKEN = 'test-token-123';
    const user = makeUser({ login: 'octo cat' });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(user));

    const result = await getUser('octo cat');
    expect(result).toEqual(user);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.github.com/users/octo%20cat');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer test-token-123');
    expect((init?.headers as Record<string, string>).Accept).toBe('application/vnd.github.v3+json');
  });

  it('omits Authorization header when GITHUB_TOKEN is absent', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(makeUser()));
    await getUser('octocat');
    const [, init] = fetchMock.mock.calls[0];
    expect((init?.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('maps 404, 429 rate-limit, and 5xx errors cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse({}, 404));
    await expect(getUser('missing')).rejects.toThrow('Not found: /users/missing');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({}, 429, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' })
    );
    await expect(getRepoDetails('org', 'repo')).rejects.toThrow(/Rate limited/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' })
    );
    await expect(getRepoLanguages('org', 'repo')).rejects.toThrow('GitHub API error: 502 Bad Gateway');
  });

  it('URL-encodes owner and repo for details, languages, and contributors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(makeRepo()))
      .mockResolvedValueOnce(jsonResponse({ TypeScript: 100 }))
      .mockResolvedValueOnce(jsonResponse([{ login: 'alice', contributions: 3, avatar_url: 'a' }]));

    await getRepoDetails('my org', 'my/repo');
    await getRepoLanguages('my org', 'my/repo');
    await getRepoContributors('my org', 'my/repo');

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo/languages');
    expect(fetchMock.mock.calls[2][0]).toBe('https://api.github.com/repos/my%20org/my%2Frepo/contributors?per_page=30');
  });

  it('paginates getUserRepos and stops on a partial page', async () => {
    const page1 = Array.from({ length: 100 }, (_, i) => makeRepo({ id: i + 1 }));
    const page2 = [makeRepo({ id: 101 }), makeRepo({ id: 102 })];
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(page1))
      .mockResolvedValueOnce(jsonResponse(page2));

    const repos = await getUserRepos('octocat');
    expect(repos).toHaveLength(102);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('page=2');
  });

  it('caps getUserRepos pagination at 5 pages (500 repos)', async () => {
    const fullPage = Array.from({ length: 100 }, (_, i) => makeRepo({ id: i + 1 }));
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => jsonResponse(fullPage));

    const repos = await getUserRepos('huge-org');
    expect(repos).toHaveLength(500);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
