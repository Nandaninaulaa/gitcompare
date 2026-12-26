import { GitHubUser, GitHubRepo, ContributionsCollection, LanguageBreakdown } from './github';

export interface UserProfile {
  user: GitHubUser;
  repos: GitHubRepo[];
  contributions: ContributionsCollection | null;
  contributionsAvailable?: boolean;
  contributionUnavailableReason?: 'missing-token' | 'fetch-failed';
  languages: LanguageBreakdown[];
  stats: UserStats;
}

export interface UserStats {
  totalStars: number;
  totalForks: number;
  totalWatchers: number;
  avgStarsPerRepo: number;
  mostStarredRepo: { name: string; stars: number } | null;
  mostForkedRepo: { name: string; forks: number } | null;
  accountAgeDays: number;
  totalContributions: number;
  contributionStreak: number;
  longestStreak: number;
  totalPRs: number;
  totalIssues: number;
  reposContributedTo: number;
  reposScanned: number;
  reposTruncated: boolean;
}

export interface ComparisonResult {
  userA: UserProfile;
  userB: UserProfile;
  insights: ComparisonInsight[];
  winner: {
    category: string;
    winner: string;
  }[];
}

export interface ComparisonInsight {
  title: string;
  description: string;
  winner: 'A' | 'B' | 'tie';
  icon: string;
}

export type MetricComparison = {
  label: string;
  valueA: number;
  valueB: number;
  format?: 'number' | 'percentage' | 'days';
};
