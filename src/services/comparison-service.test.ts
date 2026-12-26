import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { compareUsers, fetchUserProfile } from './comparison-service';
import { makeContributions, makeProfile, makeRepo, makeUser } from '@/test/factories';
import * as githubApi from '@/lib/github-api';
import * as githubGraphql from '@/lib/github-graphql';
import * as profileCache from '@/lib/profile-cache';

describe('fetchUserProfile & compareUsers', () => {
  const originalToken = process.env.GITHUB_TOKEN;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = originalToken;
    }
  });

  it('starts GraphQL contributions in parallel with REST calls when GITHUB_TOKEN is configured', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    const setCacheSpy = vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();

    let resolveUser!: (v: ReturnType<typeof makeUser>) => void;
    let resolveRepos!: (v: ReturnType<typeof makeRepo>[]) => void;
    let resolveGraphql!: (v: Awaited<ReturnType<typeof githubGraphql.getUserContributions>>) => void;

    vi.spyOn(githubApi, 'getUser').mockReturnValue(new Promise((r) => { resolveUser = r; }));
    vi.spyOn(githubApi, 'getUserRepos').mockReturnValue(new Promise((r) => { resolveRepos = r; }));
    const graphqlSpy = vi.spyOn(githubGraphql, 'getUserContributions').mockReturnValue(
      new Promise((r) => { resolveGraphql = r; })
    );

    const promise = fetchUserProfile('octo-parallel');
    // Allow microtask queue to reach Promise.all before resolving getUser/getUserRepos
    await Promise.resolve();
    expect(graphqlSpy).toHaveBeenCalledTimes(1);

    resolveUser(makeUser({ login: 'octo-parallel' }));
    resolveRepos([makeRepo({ stargazers_count: 10 })]);
    resolveGraphql({
      login: 'octo-parallel',
      name: 'Octo',
      avatarUrl: 'https://github.com/octo.png',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: 42,
          weeks: [{ contributionDays: [{ contributionCount: 2, date: '2026-12-23', weekday: 3, color: '#000' }] }],
        },
      }),
    });

    const profile = await promise;
    expect(profile.contributions?.contributionCalendar.totalContributions).toBe(42);
    expect(setCacheSpy).toHaveBeenCalledTimes(1);
  });

  it('skips caching on transient GraphQL errors when GITHUB_TOKEN is configured, but caches when token is missing', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    const setCacheSpy = vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();
    vi.spyOn(githubApi, 'getUser').mockResolvedValue(makeUser({ login: 'transient-user' }));
    vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue([makeRepo()]);
    vi.spyOn(githubGraphql, 'getUserContributions').mockRejectedValue(new Error('502 Bad Gateway'));

    const degraded = await fetchUserProfile('transient-user');
    expect(degraded.contributions).toBeNull();
    expect(degraded.stats.contributionStreak).toBe(0);
    expect(setCacheSpy).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('502 Bad Gateway'));

    delete process.env.GITHUB_TOKEN;
    const graphqlSpy = vi.spyOn(githubGraphql, 'getUserContributions');
    graphqlSpy.mockClear();
    await fetchUserProfile('no-token-user');
    expect(graphqlSpy).not.toHaveBeenCalled();
    expect(setCacheSpy).toHaveBeenCalledTimes(1);
  });

  it('coalesces simultaneous uncached requests for the same normalized username and cleans up in finally', async () => {
    delete process.env.GITHUB_TOKEN;
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();

    let resolveUser!: (v: ReturnType<typeof makeUser>) => void;
    const getUserSpy = vi
      .spyOn(githubApi, 'getUser')
      .mockImplementation(() => new Promise((r) => { resolveUser = r; }));
    vi.spyOn(githubApi, 'getUserRepos').mockResolvedValue([makeRepo()]);

    const p1 = fetchUserProfile('CoalesceUser');
    const p2 = fetchUserProfile('coalesceuser');
    await Promise.resolve();
    expect(getUserSpy).toHaveBeenCalledTimes(1);

    resolveUser(makeUser({ login: 'CoalesceUser' }));
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);

    // Subsequent call after completion initiates a fresh lookup (in-flight map cleaned up)
    getUserSpy.mockResolvedValue(makeUser({ login: 'CoalesceUser' }));
    await fetchUserProfile('coalesceuser');
    expect(getUserSpy).toHaveBeenCalledTimes(2);
  });

  it('uses canonical user.login casing and formatted numbers in compareUsers', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    vi.spyOn(profileCache, 'getCachedProfile').mockResolvedValue(null);
    vi.spyOn(profileCache, 'setCachedProfile').mockResolvedValue();
    vi.spyOn(githubApi, 'getUser').mockImplementation(async (u) =>
      u.toLowerCase() === 'alice'
        ? makeUser({ login: 'AliceCanonical', followers: 200, public_repos: 10 })
        : makeUser({ login: 'BobCanonical', followers: 50, public_repos: 5 })
    );
    vi.spyOn(githubApi, 'getUserRepos').mockImplementation(async (u) =>
      u.toLowerCase() === 'alice'
        ? [makeRepo({ stargazers_count: 1600, forks_count: 20 })]
        : [makeRepo({ stargazers_count: 100, forks_count: 5 })]
    );
    vi.spyOn(githubGraphql, 'getUserContributions').mockImplementation(async (u) => ({
      login: u,
      name: u,
      avatarUrl: 'https://github.com/u.png',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 1 },
      contributionsCollection: makeContributions({
        contributionCalendar: {
          totalContributions: u.toLowerCase() === 'alice' ? 2500 : 300,
          weeks: [],
        },
      }),
    }));

    const result = await compareUsers('alice', 'bob');
    const starWinner = result.winner.find((w) => w.category === 'Total Stars');
    expect(starWinner?.winner).toBe('AliceCanonical');

    const starInsight = result.insights.find((i) => i.title === 'Star Power');
    expect(starInsight?.description).toContain('AliceCanonical');
    expect(starInsight?.description).toContain('1.5K');

    const activeInsight = result.insights.find((i) => i.title === 'Most Active Developer');
    expect(activeInsight?.description).toContain('2.5K');
  });

  it('rebuilds longestStreak from a cached pre-change profile instead of comparing NaN', async () => {
    process.env.GITHUB_TOKEN = 'test-token';
    const staleCalendar = makeContributions({
      contributionCalendar: {
        totalContributions: 9,
        weeks: [{
          contributionDays: [
            { contributionCount: 1, date: '2026-12-01', weekday: 2, color: '#000' },
            { contributionCount: 1, date: '2026-12-02', weekday: 3, color: '#000' },
            { contributionCount: 1, date: '2026-12-03', weekday: 4, color: '#000' },
            { contributionCount: 1, date: '2026-12-04', weekday: 5, color: '#000' },
            { contributionCount: 1, date: '2026-12-05', weekday: 6, color: '#000' },
            { contributionCount: 0, date: '2026-12-06', weekday: 0, color: '#fff' },
            { contributionCount: 1, date: '2026-12-07', weekday: 1, color: '#000' },
          ],
        }],
      },
    });
    const staleProfile = makeProfile({
      user: { login: 'StaleCache' },
      stats: { contributionStreak: 1 },
    });
    delete (staleProfile.stats as { longestStreak?: number }).longestStreak;
    staleProfile.contributions = staleCalendar;

    const freshProfile = makeProfile({
      user: { login: 'FreshCache' },
      stats: { contributionStreak: 2, longestStreak: 6 },
    });

    // A valid cached streak comparison requires contribution data on both profiles.
    freshProfile.contributions = makeContributions();

    vi.spyOn(profileCache, 'getCachedProfile').mockImplementation(async (key: string) => {
      if (key.includes('stalecache')) return staleProfile;
      if (key.includes('freshcache')) return freshProfile;
      return null;
    });

    const result = await compareUsers('StaleCache', 'FreshCache');
    const maxStreak = result.winner.find((entry) => entry.category === 'Max Streak');
    expect(result.userA.stats.longestStreak).toBe(5);
    expect(result.userB.stats.longestStreak).toBe(6);
    expect(maxStreak?.winner).toBe('FreshCache');

    const consistency = result.insights.find((insight) => insight.title === 'Consistency King');
    expect(consistency?.description).toContain('6-day longest streak');
    expect(consistency?.description).not.toContain('NaN');

    // A legacy cache with no GraphQL data must not produce a streak winner.
    freshProfile.contributions = null;
    const degraded = await compareUsers('StaleCache', 'FreshCache');
    expect(degraded.userB.contributionsAvailable).toBe(false);
    expect(degraded.winner.find(entry => entry.category === 'Max Streak')).toBeUndefined();
    expect(degraded.insights.find(insight => insight.title === 'Consistency King')).toBeUndefined();
    expect(degraded.winner.find(entry => entry.category === 'Followers')).toBeDefined();
  });
});
