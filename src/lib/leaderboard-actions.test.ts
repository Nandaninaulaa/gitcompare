import { describe, expect, it, vi } from 'vitest';
import { makeProfile } from '@/test/factories';
import {
  buildComparePath,
  fetchRefreshedLeaderboardEntry,
  pruneCompareSelection,
  toggleCompareSelection,
} from './leaderboard-actions';

describe('leaderboard compare selection helpers', () => {
  it('caps selection at 2 users and toggles case-insensitively', () => {
    let sel = toggleCompareSelection([], 'Alice');
    expect(sel).toEqual(['Alice']);

    sel = toggleCompareSelection(sel, 'Bob');
    expect(sel).toEqual(['Alice', 'Bob']);

    // Selecting a 3rd user is ignored.
    expect(toggleCompareSelection(sel, 'Charlie')).toEqual(['Alice', 'Bob']);

    // Deselecting works case-insensitively.
    sel = toggleCompareSelection(sel, 'alice');
    expect(sel).toEqual(['Bob']);
  });

  it('prunes deleted usernames and builds compare URL when 2 are selected', () => {
    expect(pruneCompareSelection(['Alice', 'Bob'], ['bob', 'charlie'])).toEqual(['Bob']);
    expect(buildComparePath(['Alice'])).toBeNull();
    expect(buildComparePath(['Alice', 'Bob'])).toBe('/compare?user1=Alice&user2=Bob');
  });
});

describe('fetchRefreshedLeaderboardEntry', () => {
  it('recomputes a leaderboard entry from fresh /api/github/user payload', async () => {
    const profile = makeProfile({
      user: { login: 'octocat', followers: 50 },
      stats: { totalStars: 420 },
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(profile), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const entry = await fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/github/user?username=octocat',
      expect.objectContaining({ signal: undefined }),
    );
    expect(entry.username).toBe('octocat');
    expect(entry.stars).toBe(420);
    expect(entry.followers).toBe(50);
    expect(typeof entry.addedAt).toBe('string');
  });

  it('throws server error message on rate limit or failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'GitHub API rate limit exceeded' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock }),
    ).rejects.toThrow('GitHub API rate limit exceeded');
  });

  it('rejects malformed profile payloads', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ bad: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      fetchRefreshedLeaderboardEntry('octocat', { fetchImpl: fetchMock }),
    ).rejects.toThrow(/Invalid profile payload/);
  });
});
