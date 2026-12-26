import {
  getCachedProfile,
  getProfileCacheKey,
  setCachedProfile,
} from '@/lib/profile-cache';
import { getUser, getUserRepos } from '@/lib/github-api';
import { getUserContributions, calculateContributionStreak, calculateLongestStreak } from '@/lib/github-graphql';
import { UserProfile, ComparisonResult, ComparisonInsight, MetricComparison } from '@/types/comparison';
import { calculateUserStats, calculateLanguageBreakdown } from '@/utils/calculations';
import { formatNumber, getDaysBetween } from '@/utils/format';
import { getProfileRepoScan } from '@/utils/repository-highlights';

const inFlightProfiles = new Map<string, Promise<UserProfile>>();

function ensureLongestStreak(profile: UserProfile): UserProfile {
  if (Number.isFinite(profile.stats?.longestStreak) && Number.isFinite(profile.stats?.reposScanned)) {
    return profile;
  }

  const longestStreak = profile.contributions
    ? calculateLongestStreak(profile.contributions)
    : Number.isFinite(profile.stats?.contributionStreak)
      ? profile.stats.contributionStreak
      : 0;

  return {
    ...profile,
    stats: {
      ...profile.stats,
      longestStreak: Number.isFinite(profile.stats?.longestStreak) ? profile.stats.longestStreak : longestStreak,
      ...getProfileRepoScan(profile),
    },
  };
}

async function loadUserProfile(username: string, cacheKey: string): Promise<UserProfile> {
  const hasToken = Boolean(process.env.GITHUB_TOKEN?.trim());
  const cachedProfile = await getCachedProfile<UserProfile>(cacheKey);
  if (cachedProfile) {
    return ensureLongestStreak({ ...cachedProfile, contributionsAvailable: cachedProfile.contributions != null, contributionUnavailableReason: cachedProfile.contributions != null ? undefined : hasToken ? 'fetch-failed' : 'missing-token' });
  }

  let contributions = null;
  let streak = 0;
  let longestStreak = 0;
  let graphqlFailed = false;

  const graphqlPromise = hasToken
    ? getUserContributions(username)
        .then((data) => ({ ok: true as const, data }))
        .catch((err: unknown) => ({ ok: false as const, error: err }))
    : Promise.resolve(null);

  const [user, repos, graphqlOutcome] = await Promise.all([
    getUser(username),
    getUserRepos(username),
    graphqlPromise,
  ]);

  if (!hasToken) {
    console.warn(`Skipping GraphQL contribution fetch for ${username}: GITHUB_TOKEN is not configured`);
  } else if (graphqlOutcome) {
    if (graphqlOutcome.ok) {
      contributions = graphqlOutcome.data.contributionsCollection;
      streak = calculateContributionStreak(contributions);
      longestStreak = calculateLongestStreak(contributions);
    } else {
      graphqlFailed = true;
      const reason =
        graphqlOutcome.error instanceof Error
          ? graphqlOutcome.error.message
          : String(graphqlOutcome.error);
      console.warn(`Could not fetch contribution data for ${username}: ${reason}`);
    }
  }

  const stats = calculateUserStats(repos, contributions, streak, longestStreak, user.public_repos);
  stats.accountAgeDays = getDaysBetween(user.created_at, new Date().toISOString());
  const languages = calculateLanguageBreakdown(repos);

  const profile: UserProfile = {
    user,
    repos,
    contributions,
    contributionsAvailable: contributions !== null,
    contributionUnavailableReason: contributions !== null ? undefined : hasToken ? 'fetch-failed' : 'missing-token',
    languages,
    stats,
  };

  if (!graphqlFailed) {
    await setCachedProfile(cacheKey, profile);
  }

  return profile;
}

export async function fetchUserProfile(username: string): Promise<UserProfile> {
  const cacheKey = getProfileCacheKey(username);
  const existing = inFlightProfiles.get(cacheKey);
  if (existing) {
    return existing;
  }

  const promise = loadUserProfile(username, cacheKey).finally(() => {
    inFlightProfiles.delete(cacheKey);
  });
  inFlightProfiles.set(cacheKey, promise);

  return promise;
}
export async function compareUsers(usernameA: string, usernameB: string): Promise<ComparisonResult> {
  const [userA, userB] = await Promise.all([
    fetchUserProfile(usernameA),
    fetchUserProfile(usernameB),
  ]);

  const metrics: MetricComparison[] = [
    { label: 'Followers', valueA: userA.user.followers, valueB: userB.user.followers },
    { label: 'Public Repos', valueA: userA.user.public_repos, valueB: userB.user.public_repos },
    { label: 'Total Stars', valueA: userA.stats.totalStars, valueB: userB.stats.totalStars },
    { label: 'Total Forks', valueA: userA.stats.totalForks, valueB: userB.stats.totalForks },
    { label: 'Contributions', valueA: userA.stats.totalContributions, valueB: userB.stats.totalContributions },
    { label: 'Max Streak', valueA: userA.stats.longestStreak, valueB: userB.stats.longestStreak, format: 'days' },
    { label: 'Pull Requests', valueA: userA.stats.totalPRs, valueB: userB.stats.totalPRs },
    { label: 'Issues', valueA: userA.stats.totalIssues, valueB: userB.stats.totalIssues },
  ];

  const canonicalA = userA.user.login || usernameA;
  const canonicalB = userB.user.login || usernameB;

  const winner = metrics.filter(m => (userA.contributionsAvailable && userB.contributionsAvailable) || !['Contributions', 'Max Streak', 'Pull Requests', 'Issues'].includes(m.label)).map(m => ({
    category: m.label,
    winner: m.valueA > m.valueB ? canonicalA : m.valueB > m.valueA ? canonicalB : 'tie',
  }));

  const insights = generateInsights(userA, userB, canonicalA, canonicalB);

  return { userA, userB, insights, winner };
}

function generateInsights(
  userA: UserProfile,
  userB: UserProfile,
  nameA: string,
  nameB: string
): ComparisonInsight[] {
  const insights: ComparisonInsight[] = [];

  // Stars comparison
  if (userA.stats.totalStars !== userB.stats.totalStars) {
    const starWinner = userA.stats.totalStars > userB.stats.totalStars ? nameA : nameB;
    const starDiff = Math.abs(userA.stats.totalStars - userB.stats.totalStars);
    insights.push({
      title: 'Star Power',
      description: `${starWinner} has ${formatNumber(starDiff)} more stars across their repositories`,
      winner: userA.stats.totalStars > userB.stats.totalStars ? 'A' : 'B',
      icon: '⭐',
    });
  }

  // Contribution activity
  if (userA.contributionsAvailable && userB.contributionsAvailable && userA.stats.totalContributions !== userB.stats.totalContributions) {
    const contribWinner = userA.stats.totalContributions > userB.stats.totalContributions ? nameA : nameB;
    insights.push({
      title: 'Most Active Developer',
      description: `${contribWinner} is more active with ${formatNumber(Math.max(userA.stats.totalContributions, userB.stats.totalContributions))} contributions`,
      winner: userA.stats.totalContributions > userB.stats.totalContributions ? 'A' : 'B',
      icon: '🔥',
    });
  }

  // Language diversity
  if (userA.languages.length !== userB.languages.length) {
    const langWinner = userA.languages.length > userB.languages.length ? nameA : nameB;
    insights.push({
      title: 'Language Diversity',
      description: `${langWinner} is more diverse, using ${formatNumber(Math.max(userA.languages.length, userB.languages.length))} languages`,
      winner: userA.languages.length > userB.languages.length ? 'A' : 'B',
      icon: '🌐',
    });
  }

  // Community engagement
  const engagementA = userA.user.followers + userA.stats.totalStars;
  const engagementB = userB.user.followers + userB.stats.totalStars;
  if (engagementA !== engagementB) {
    const engagementWinner = engagementA > engagementB ? nameA : nameB;
    insights.push({
      title: 'Community Engagement',
      description: `${engagementWinner} has stronger community engagement`,
      winner: engagementA > engagementB ? 'A' : 'B',
      icon: '👥',
    });
  }

  // Consistency
  if (userA.contributionsAvailable && userB.contributionsAvailable && userA.stats.longestStreak !== userB.stats.longestStreak) {
    const streakWinner = userA.stats.longestStreak > userB.stats.longestStreak ? nameA : nameB;
    insights.push({
      title: 'Consistency King',
      description: `${streakWinner} has a ${formatNumber(Math.max(userA.stats.longestStreak, userB.stats.longestStreak))}-day longest streak`,
      winner: userA.stats.longestStreak > userB.stats.longestStreak ? 'A' : 'B',
      icon: '📈',
    });
  }

  return insights;
}
