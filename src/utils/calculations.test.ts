import { describe, expect, it } from 'vitest';
import {
  calculateBadges,
  calculateDeveloperScore,
  calculateLanguageBreakdown,
  calculateUserStats,
} from './calculations';
import { LANGUAGE_COLORS, SCORE_WEIGHTS } from './constants';
import { makeContributions, makeLanguages, makeProfile, makeRepo } from '@/test/factories';

describe('calculateUserStats', () => {
  it('totals stars/forks/watchers and picks the top repos', () => {
    const repos = [
      makeRepo({ name: 'small', stargazers_count: 3, forks_count: 1, watchers_count: 2 }),
      makeRepo({ name: 'popular', stargazers_count: 7, forks_count: 4, watchers_count: 5 }),
      makeRepo({ name: 'forked-a-lot', stargazers_count: 0, forks_count: 9, watchers_count: 1 }),
    ];
    const stats = calculateUserStats(repos, null, 12, 20);
    expect(stats.totalStars).toBe(10);
    expect(stats.totalForks).toBe(14);
    expect(stats.totalWatchers).toBe(8);
    expect(stats.avgStarsPerRepo).toBe(3.3); // 10 / 3, one decimal
    expect(stats.mostStarredRepo).toEqual({ name: 'popular', stars: 7 });
    expect(stats.mostForkedRepo).toEqual({ name: 'forked-a-lot', forks: 9 });
    expect(stats.contributionStreak).toBe(12);
    expect(stats.longestStreak).toBe(20);
  });

  it('reads contribution totals when present', () => {
    const contributions = makeContributions({
      totalPullRequestContributions: 21,
      totalIssueContributions: 8,
      totalRepositoryContributions: 5,
      contributionCalendar: { totalContributions: 640, weeks: [] },
    });
    const stats = calculateUserStats([], contributions, 3);
    expect(stats.totalContributions).toBe(640);
    expect(stats.totalPRs).toBe(21);
    expect(stats.totalIssues).toBe(8);
    expect(stats.reposContributedTo).toBe(5);
  });

  it('handles no repos and no contributions without dividing by zero', () => {
    const stats = calculateUserStats([], null, 0);
    expect(stats).toMatchObject({
      totalStars: 0,
      totalForks: 0,
      avgStarsPerRepo: 0,
      mostStarredRepo: null,
      mostForkedRepo: null,
      totalContributions: 0,
      totalPRs: 0,
    });
  });

  it('does not mutate the input repo order', () => {
    const repos = [
      makeRepo({ name: 'a', stargazers_count: 1 }),
      makeRepo({ name: 'b', stargazers_count: 50 }),
    ];
    calculateUserStats(repos, null, 0);
    expect(repos.map((r) => r.name)).toEqual(['a', 'b']);
  });
});

describe('calculateLanguageBreakdown', () => {
  it('excludes forks and repos without a language', () => {
    const repos = [
      makeRepo({ language: 'TypeScript' }),
      makeRepo({ language: 'TypeScript' }),
      makeRepo({ language: 'Python' }),
      makeRepo({ language: 'Rust', fork: true }), // fork: must not count
      makeRepo({ language: null }),
    ];
    const breakdown = calculateLanguageBreakdown(repos);
    expect(breakdown.map((l) => l.name)).toEqual(['TypeScript', 'Python']);
    expect(breakdown[0]).toMatchObject({ bytes: 2, percentage: 66.7 });
    expect(breakdown[1]).toMatchObject({ bytes: 1, percentage: 33.3 });
  });

  it('uses the known colour and falls back for unknown languages', () => {
    const breakdown = calculateLanguageBreakdown([
      makeRepo({ language: 'TypeScript' }),
      makeRepo({ language: 'Brainfuck' }),
    ]);
    const byName = Object.fromEntries(breakdown.map((l) => [l.name, l.color]));
    expect(byName.TypeScript).toBe(LANGUAGE_COLORS.TypeScript);
    expect(byName.Brainfuck).toBe(LANGUAGE_COLORS.default);
  });

  it('returns [] when there is nothing to count', () => {
    expect(calculateLanguageBreakdown([])).toEqual([]);
    expect(calculateLanguageBreakdown([makeRepo({ language: 'Go', fork: true })])).toEqual([]);
    expect(calculateLanguageBreakdown([makeRepo({ language: null })])).toEqual([]);
  });

  it('caps the list at the top 10 languages, sorted by share', () => {
    const repos = Array.from({ length: 12 }, (_, i) =>
      // lang-0 gets 12 repos, lang-1 gets 11, ... so ordering is unambiguous
      Array.from({ length: 12 - i }, () => makeRepo({ language: `Lang${i}` })),
    ).flat();
    const breakdown = calculateLanguageBreakdown(repos);
    expect(breakdown).toHaveLength(10);
    expect(breakdown[0].name).toBe('Lang0');
    expect(breakdown[9].name).toBe('Lang9');
    const percentages = breakdown.map((l) => l.percentage);
    expect(percentages).toEqual([...percentages].sort((a, b) => b - a));
  });
});

describe('calculateDeveloperScore', () => {
  it('scores an empty profile as 0 across the board', () => {
    const score = calculateDeveloperScore(makeProfile());
    expect(score.overall).toBe(0);
    expect(score.breakdown).toEqual({
      code: 0, community: 0, consistency: 0, diversity: 0, impact: 0, growth: 0,
    });
  });

  it('caps every dimension (and the overall) at 100', () => {
    const score = calculateDeveloperScore(makeProfile({
      user: { followers: 500, public_repos: 80 },
      stats: {
        totalStars: 5000, totalForks: 900, totalContributions: 4000,
        totalPRs: 300, contributionStreak: 120, reposContributedTo: 40,
      },
      languages: makeLanguages(['TypeScript', 'Python', 'Go', 'Rust', 'Java', 'C++']),
    }));
    expect(score.overall).toBe(100);
    for (const value of Object.values(score.breakdown)) expect(value).toBe(100);
  });

  it('applies the documented weights to a mid-size profile', () => {
    // code 50, community 50, consistency 75, diversity 40, impact 100, growth 50
    // overall = 50*.25 + 50*.15 + 75*.25 + 40*.1 + 100*.15 + 50*.1 = 62.75 -> 63
    const score = calculateDeveloperScore(makeProfile({
      user: { followers: 50, public_repos: 10 },
      stats: {
        totalStars: 250, totalForks: 25, totalContributions: 500,
        totalPRs: 25, contributionStreak: 15, reposContributedTo: 5,
      },
      languages: makeLanguages(['TypeScript', 'Python']),
    }));
    expect(score.breakdown).toEqual({
      code: 50, community: 50, consistency: 75, diversity: 40, impact: 100, growth: 50,
    });
    expect(score.overall).toBe(63);
  });

  it('diversity reaches 100 at five languages', () => {
    const four = calculateDeveloperScore(makeProfile({
      languages: makeLanguages(['A', 'B', 'C', 'D']),
    }));
    const five = calculateDeveloperScore(makeProfile({
      languages: makeLanguages(['A', 'B', 'C', 'D', 'E']),
    }));
    expect(four.breakdown.diversity).toBe(80);
    expect(five.breakdown.diversity).toBe(100);
  });

  it('uses SCORE_WEIGHTS summing to 1 and maps Jupyter Notebook color', () => {
    const sum = Object.values(SCORE_WEIGHTS).reduce((acc, w) => acc + w, 0);
    expect(sum).toBeCloseTo(1, 10);
    expect(LANGUAGE_COLORS['Jupyter Notebook']).toBe('#DA5B0B');
  });
});

describe('calculateBadges', () => {
  const badge = (profile: ReturnType<typeof makeProfile>, id: string) =>
    calculateBadges(profile).find((b) => b.id === id)!;

  it('returns every defined badge, unearned for an empty profile', () => {
    const badges = calculateBadges(makeProfile());
    expect(badges).toHaveLength(10);
    expect(badges.every((b) => !b.earned && b.tier === 'bronze')).toBe(true);
  });

  it('earns a badge exactly at its threshold, not one below', () => {
    expect(badge(makeProfile({ stats: { totalStars: 99 } }), 'star-collector').earned).toBe(false);
    expect(badge(makeProfile({ stats: { totalStars: 100 } }), 'star-collector').earned).toBe(true);
  });

  it('scales tier at 2x / 5x / 10x the threshold', () => {
    const tierAt = (stars: number) =>
      badge(makeProfile({ stats: { totalStars: stars } }), 'star-collector').tier;
    expect(tierAt(100)).toBe('bronze');
    expect(tierAt(199)).toBe('bronze');
    expect(tierAt(200)).toBe('silver');
    expect(tierAt(500)).toBe('gold');
    expect(tierAt(1000)).toBe('platinum');
  });

  it('reads each badge from its own metric', () => {
    const profile = makeProfile({
      user: { followers: 100, public_repos: 50 },
      stats: {
        totalForks: 100, totalContributions: 500, contributionStreak: 30,
        totalIssues: 50, totalPRs: 50,
      },
      languages: makeLanguages(['A', 'B', 'C', 'D', 'E']),
    });
    const earned = calculateBadges(profile).filter((b) => b.earned).map((b) => b.id);
    expect(earned).toEqual(expect.arrayContaining([
      'polyglot', 'prolific', 'community-leader', 'open-sourcerer',
      'fork-master', 'streak-keeper', 'issue-hunter', 'pr-machine',
    ]));
    // No stars, so the two star badges stay unearned.
    expect(earned).not.toContain('star-collector');
    expect(earned).not.toContain('star-magnet');
  });
});
