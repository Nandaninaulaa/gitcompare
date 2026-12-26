import type { ContributionsCollection, GitHubRepo, GitHubUser, LanguageBreakdown } from '@/types/github';
import type { UserProfile, UserStats } from '@/types/comparison';

/** Shared fixtures for the unit tests — plain objects, no network, no randomness. */

export function makeRepo(overrides: Partial<GitHubRepo> = {}): GitHubRepo {
  return {
    id: 1,
    name: 'repo',
    full_name: 'octo/repo',
    html_url: 'https://github.com/octo/repo',
    description: null,
    fork: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-06-01T00:00:00Z',
    pushed_at: '2024-06-01T00:00:00Z',
    homepage: null,
    size: 100,
    stargazers_count: 0,
    watchers_count: 0,
    language: 'TypeScript',
    forks_count: 0,
    open_issues_count: 0,
    license: null,
    topics: [],
    visibility: 'public',
    default_branch: 'master',
    ...overrides,
  };
}

export function makeContributions(
  overrides: Partial<ContributionsCollection> = {},
): ContributionsCollection {
  return {
    totalCommitContributions: 0,
    totalPullRequestContributions: 0,
    totalIssueContributions: 0,
    totalRepositoryContributions: 0,
    contributionCalendar: { totalContributions: 0, weeks: [] },
    ...overrides,
  };
}

export function makeStats(overrides: Partial<UserStats> = {}): UserStats {
  return {
    totalStars: 0,
    totalForks: 0,
    totalWatchers: 0,
    avgStarsPerRepo: 0,
    mostStarredRepo: null,
    mostForkedRepo: null,
    accountAgeDays: 0,
    totalContributions: 0,
    contributionStreak: 0,
    longestStreak: 0,
    totalPRs: 0,
    totalIssues: 0,
    reposContributedTo: 0,
    reposScanned: 0,
    reposTruncated: false,
    ...overrides,
  };
}

export function makeUser(overrides: Partial<GitHubUser> = {}): GitHubUser {
  return {
    login: 'octo',
    id: 1,
    avatar_url: 'https://github.com/octo.png',
    html_url: 'https://github.com/octo',
    name: 'Octo Cat',
    company: null,
    blog: null,
    location: null,
    email: null,
    bio: null,
    twitter_username: null,
    public_repos: 0,
    public_gists: 0,
    followers: 0,
    following: 0,
    created_at: '2020-01-01T00:00:00Z',
    updated_at: '2024-06-01T00:00:00Z',
    ...overrides,
  };
}

export function makeLanguages(names: string[]): LanguageBreakdown[] {
  return names.map((name, i) => ({
    name,
    bytes: names.length - i,
    percentage: Math.round((100 / names.length) * 10) / 10,
    color: '#000000',
  }));
}

export function makeProfile(overrides: {
  user?: Partial<GitHubUser>;
  stats?: Partial<UserStats>;
  languages?: LanguageBreakdown[];
  repos?: GitHubRepo[];
} = {}): UserProfile {
  return {
    user: makeUser(overrides.user),
    repos: overrides.repos ?? [],
    contributions: null,
    languages: overrides.languages ?? [],
    stats: makeStats(overrides.stats),
  };
}
