import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateContributionStreak,
  calculateLongestStreak,
  getUserContributions,
} from './github-graphql';
import type { ContributionsCollection, GraphQLUser } from '@/types/github';

function calendarFromCounts(counts: number[]): ContributionsCollection {
  const start = Date.UTC(2024, 0, 1);
  const days = counts.map((contributionCount, index) => {
    const date = new Date(start + index * 24 * 60 * 60 * 1000);
    return {
      contributionCount,
      date: date.toISOString().slice(0, 10),
      weekday: date.getUTCDay(),
      color: contributionCount > 0 ? '#216e39' : '#ebedf0',
    };
  });

  const weeks = [];
  for (let i = 0; i < days.length; i += 7) {
    weeks.push({ contributionDays: days.slice(i, i + 7) });
  }

  return {
    totalCommitContributions: counts.reduce((sum, count) => sum + count, 0),
    totalPullRequestContributions: 0,
    totalIssueContributions: 0,
    totalRepositoryContributions: 0,
    contributionCalendar: {
      totalContributions: counts.reduce((sum, count) => sum + count, 0),
      weeks,
    },
  };
}

describe('calculateContributionStreak', () => {
  it('returns 0 for an empty calendar', () => {
    expect(calculateContributionStreak(calendarFromCounts([]))).toBe(0);
  });

  it('returns 0 when every day is zero', () => {
    expect(calculateContributionStreak(calendarFromCounts([0, 0, 0]))).toBe(0);
  });

  it('ignores trailing zeros so an empty today does not wipe the current streak', () => {
    expect(calculateContributionStreak(calendarFromCounts([1, 1, 1, 0]))).toBe(3);
  });
});

describe('calculateLongestStreak', () => {
  it('returns 0 for an empty calendar', () => {
    expect(calculateLongestStreak(calendarFromCounts([]))).toBe(0);
  });

  it('returns 0 when every day is zero', () => {
    expect(calculateLongestStreak(calendarFromCounts([0, 0, 0, 0]))).toBe(0);
  });

  it('counts a single active day', () => {
    expect(calculateLongestStreak(calendarFromCounts([0, 4, 0]))).toBe(1);
  });

  it('keeps the mid-year run even when the current streak is shorter', () => {
    const counts = [1, 1, 1, 1, 1, 0, 1, 1, 0];
    expect(calculateContributionStreak(calendarFromCounts(counts))).toBe(2);
    expect(calculateLongestStreak(calendarFromCounts(counts))).toBe(5);
  });

  it('does not treat a trailing empty today as the longest streak', () => {
    expect(calculateLongestStreak(calendarFromCounts([1, 1, 0]))).toBe(2);
  });
});

describe('getUserContributions (#77)', () => {
  const originalToken = process.env.GITHUB_TOKEN;

  beforeEach(() => {
    process.env.GITHUB_TOKEN = 'test-graphql-token';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  });

  it('throws when GITHUB_TOKEN is missing', async () => {
    delete process.env.GITHUB_TOKEN;
    await expect(getUserContributions('octocat')).rejects.toThrow(
      'GitHub token is required for GraphQL API access'
    );
  });

  it('queries contributions without the unused repositories selection', async () => {
    const mockUser: GraphQLUser = {
      login: 'octocat',
      name: 'Octo Cat',
      avatarUrl: 'https://github.com/octocat.png',
      bio: null,
      followers: { totalCount: 10 },
      following: { totalCount: 5 },
      contributionsCollection: calendarFromCounts([1, 2]),
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { user: mockUser } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const result = await getUserContributions('octocat');
    expect(result).toEqual(mockUser);

    const [, init] = fetchMock.mock.calls[0];
    const parsedBody = JSON.parse(String(init?.body)) as { query: string; variables: Record<string, string> };
    expect(parsedBody.variables).toEqual({ userName: 'octocat' });
    expect(parsedBody.query).not.toContain('repositories(');
    expect(parsedBody.query).toContain('contributionsCollection');
  });

  it('handles HTTP rate-limit and server errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', {
        status: 429,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' },
      })
    );
    await expect(getUserContributions('octocat')).rejects.toThrow(/Rate limited/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Error', { status: 503, statusText: 'Service Unavailable' })
    );
    await expect(getUserContributions('octocat')).rejects.toThrow(
      'GraphQL API error: 503 Service Unavailable'
    );
  });

  it('surfaces GraphQL errors array and missing user payload', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { user: null }, errors: [{ message: 'Bad credentials' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    await expect(getUserContributions('octocat')).rejects.toThrow('GraphQL error: Bad credentials');

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { user: null } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    await expect(getUserContributions('ghost')).rejects.toThrow('Not found: GitHub user "ghost"');
  });
});
