import type { ComparisonInsight, UserProfile } from '@/types/comparison';
import { formatNumber } from './format';

export interface RepoScanInfo {
  reposScanned: number;
  reposTruncated: boolean;
}

export function getRepoScanInfo(reposScanned: number, publicRepos?: number): RepoScanInfo {
  const scanned = Math.max(0, Math.floor(reposScanned) || 0);
  return {
    reposScanned: scanned,
    reposTruncated: typeof publicRepos === 'number' && publicRepos > scanned,
  };
}

export function getProfileRepoScan(profile: UserProfile): RepoScanInfo {
  if (Number.isFinite(profile.stats?.reposScanned)) {
    return {
      reposScanned: profile.stats.reposScanned,
      reposTruncated: Boolean(profile.stats.reposTruncated),
    };
  }
  return getRepoScanInfo(profile.repos?.length ?? 0, profile.user?.public_repos);
}

export interface RepositoryHighlight {
  label: string;
  value: string;
  detail: string;
}

export function getRepositoryHighlights(profile: UserProfile): RepositoryHighlight[] {
  const { stats } = profile;
  return [
    {
      label: 'Most starred repo',
      value: stats.mostStarredRepo?.name ?? 'No repositories yet',
      detail: stats.mostStarredRepo
        ? `${formatNumber(stats.mostStarredRepo.stars)} stars`
        : 'Nothing to highlight',
    },
    {
      label: 'Most forked repo',
      value: stats.mostForkedRepo?.name ?? 'No repositories yet',
      detail: stats.mostForkedRepo
        ? `${formatNumber(stats.mostForkedRepo.forks)} forks`
        : 'Nothing to highlight',
    },
    {
      label: 'Average stars per repo',
      value: formatNumber(stats.avgStarsPerRepo),
      detail: 'Across scanned repositories',
    },
    {
      label: 'Repos contributed to',
      value: formatNumber(stats.reposContributedTo),
      detail: stats.reposContributedTo > 0 ? 'From contribution data' : 'No contribution data',
    },
  ];
}

export function getInsightWinnerBadge(
  winner: ComparisonInsight['winner'],
  loginA: string,
  loginB: string,
): { label: string; className: string } {
  if (winner === 'A') {
    return {
      label: `@${loginA}`,
      className: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    };
  }
  if (winner === 'B') {
    return {
      label: `@${loginB}`,
      className: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300',
    };
  }
  return {
    label: 'Tie',
    className: 'border-border bg-muted text-muted-foreground dark:border-white/10 dark:bg-white/5',
  };
}
