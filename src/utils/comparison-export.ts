import type { ComparisonResult, UserProfile } from '@/types/comparison';
import { safeFilenamePart } from '@/utils/pdf-pagination';

function toExportProfile({ user, stats, contributions, languages }: UserProfile) {
  return {
    login: user.login,
    publicRepos: user.public_repos,
    followers: user.followers,
    following: user.following,
    stats: {
      totalStars: stats.totalStars,
      totalForks: stats.totalForks,
      totalWatchers: stats.totalWatchers,
      avgStarsPerRepo: stats.avgStarsPerRepo,
      accountAgeDays: stats.accountAgeDays,
      totalContributions: contributions ? stats.totalContributions : null,
      contributionStreak: contributions ? stats.contributionStreak : null,
      longestStreak: contributions ? stats.longestStreak : null,
      totalPRs: contributions ? stats.totalPRs : null,
      totalIssues: contributions ? stats.totalIssues : null,
      reposContributedTo: contributions ? stats.reposContributedTo : null,
    },
    languages: languages.map(({ name, bytes, percentage }) => ({ name, bytes, percentage })),
  };
}

function toExportReport(result: ComparisonResult) {
  return {
    schemaVersion: 1,
    userA: toExportProfile(result.userA),
    userB: toExportProfile(result.userB),
    insights: result.insights.map(({ title, description, winner }) => ({ title, description, winner })),
    winner: result.winner.map(({ category, winner }) => ({ category, winner })),
  };
}

type Cell = string | number | null;

function escapeCell(value: Cell): string {
  if (value === null) return 'N/A';
  return String(value)
    .replace(/[\r\n]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\\|`*_[\]~]/g, '\\$&');
}

function tableRow(...cells: Cell[]): string {
  return `| ${cells.map(escapeCell).join(' | ')} |`;
}

export function formatComparisonJSON(result: ComparisonResult): string {
  return JSON.stringify(toExportReport(result), null, 2) + '\n';
}

export function formatComparisonMarkdown(result: ComparisonResult): string {
  const { userA: a, userB: b, insights, winner } = toExportReport(result);
  const profileKeys = ['publicRepos', 'followers', 'following'] as const;
  const statKeys = Object.keys(a.stats) as (keyof typeof a.stats)[];

  const lines = [
    '# GitCompare report',
    '',
    tableRow('Metric', a.login, b.login),
    '| --- | --- | --- |',
    ...profileKeys.map((key) => tableRow(key, a[key], b[key])),
    ...statKeys.map((key) => tableRow(key, a.stats[key], b.stats[key])),
    '',
    '## Languages',
    '',
    '| Profile | Language | Repos | Percentage |',
    '| --- | --- | --- | --- |',
    // `bytes` holds the repository count (see LanguageBreakdown).
    ...[a, b].flatMap((p) => p.languages.map((l) => tableRow(p.login, l.name, l.bytes, l.percentage))),
    '',
    '## Insights',
    '',
    '| Title | Description | Winner |',
    '| --- | --- | --- |',
    ...insights.map((i) => tableRow(i.title, i.description, i.winner)),
    '',
    '## Category winners',
    '',
    '| Category | Winner |',
    '| --- | --- |',
    ...winner.map((w) => tableRow(w.category, w.winner)),
  ];
  return lines.join('\n') + '\n';
}

export function comparisonExportFilename(loginA: string, loginB: string, extension: 'md' | 'json'): string {
  return `gitcompare-${safeFilenamePart(loginA)}-vs-${safeFilenamePart(loginB)}.${extension}`;
}
