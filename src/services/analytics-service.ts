import { UserProfile } from '@/types/comparison';
import { DeveloperScore, AchievementBadge, LeaderboardEntry } from '@/types/analytics';
import { calculateDeveloperScore, calculateBadges } from '@/utils/calculations';

export function getAnalytics(profile: UserProfile) {
  const score = calculateDeveloperScore(profile);
  const badges = calculateBadges(profile);
  
  return {
    score,
    badges,
    insights: generateAnalyticsInsights(profile, score, badges),
  };
}

function generateAnalyticsInsights(
  profile: UserProfile,
  score: DeveloperScore,
  badges: AchievementBadge[]
) {
  const insights: { title: string; value: string; description: string; trend: 'up' | 'down' | 'neutral' }[] = [];
  
  insights.push({
    title: 'Developer Score',
    value: `${score.overall}/100`,
    description: score.overall >= 70 ? 'Outstanding developer profile!' : score.overall >= 40 ? 'Growing developer profile' : 'Emerging developer profile',
    trend: score.overall >= 50 ? 'up' : 'neutral',
  });
  
  const earnedBadges = badges.filter(b => b.earned);
  insights.push({
    title: 'Achievements',
    value: `${earnedBadges.length}/${badges.length}`,
    description: `Earned ${earnedBadges.length} out of ${badges.length} achievement badges`,
    trend: earnedBadges.length > 3 ? 'up' : 'neutral',
  });
  
  insights.push({
    title: 'Top Language',
    value: profile.languages[0]?.name || 'N/A',
    description: profile.languages[0] ? `${profile.languages[0].percentage}% of repositories` : 'No language data',
    trend: 'neutral',
  });
  
  const repoQuality = profile.stats.totalStars / Math.max(1, profile.user.public_repos);
  insights.push({
    title: 'Repo Quality',
    value: repoQuality.toFixed(1),
    description: `Average ${repoQuality.toFixed(1)} stars per repository`,
    trend: repoQuality >= 5 ? 'up' : repoQuality >= 1 ? 'neutral' : 'down',
  });
  
  return insights;
}

export function createLeaderboardEntry(profile: UserProfile): LeaderboardEntry {
  return {
    username: profile.user.login,
    avatarUrl: profile.user.avatar_url,
    score: calculateDeveloperScore(profile).overall,
    stars: profile.stats.totalStars,
    followers: profile.user.followers,
    repos: profile.user.public_repos,
    contributions: profile.stats.totalContributions,
    addedAt: new Date().toISOString(),
  };
}

const LEADERBOARD_KEY = 'gitcompare_leaderboard';

function isLeaderboardEntry(value: unknown): value is LeaderboardEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<LeaderboardEntry>;
  return typeof entry.username === 'string'
    && entry.username.trim().length > 0
    && typeof entry.avatarUrl === 'string'
    && typeof entry.addedAt === 'string'
    && [entry.score, entry.stars, entry.followers, entry.repos, entry.contributions]
      .every((number) => typeof number === 'number' && Number.isFinite(number));
}

export function getLeaderboard(): LeaderboardEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(LEADERBOARD_KEY);
    const parsed: unknown = data ? JSON.parse(data) : [];
    return Array.isArray(parsed) ? parsed.filter(isLeaderboardEntry) : [];
  } catch {
    return [];
  }
}

function saveLeaderboard(entries: LeaderboardEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
  } catch {
    // Persistence can be unavailable or exceed quota; the caller still gets the new list.
  }
}

export function addToLeaderboard(entry: LeaderboardEntry): LeaderboardEntry[] {
  const username = entry.username.toLowerCase();
  const current = getLeaderboard().filter(e => e.username.toLowerCase() !== username);
  current.push(entry);
  const sorted = current.sort((a, b) => b.score - a.score);
  saveLeaderboard(sorted);
  return sorted;
}

export function removeFromLeaderboard(username: string): LeaderboardEntry[] {
  const target = username.toLowerCase();
  const current = getLeaderboard().filter(e => e.username.toLowerCase() !== target);
  saveLeaderboard(current);
  return current;
}

export function clearLeaderboard(): LeaderboardEntry[] {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(LEADERBOARD_KEY);
    } catch {
      // Storage can be blocked; clearing the current view should still be safe.
    }
  }
  return [];
}
