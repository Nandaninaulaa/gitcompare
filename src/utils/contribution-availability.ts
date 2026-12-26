import type { UserProfile } from '@/types/comparison';

export function contributionNotice(profile: Pick<UserProfile, 'contributions' | 'contributionsAvailable' | 'contributionUnavailableReason'>): string | null {
  if (profile.contributionsAvailable ?? (profile.contributions !== null)) return null;
  if (profile.contributionUnavailableReason === 'missing-token') {
    return 'GitHub GraphQL contribution and streak statistics require a server-side GITHUB_TOKEN in .env.local. Ask the application administrator to configure it and restart the app.';
  }
  return 'GitHub GraphQL contribution data is currently unavailable. Please try again later.';
}
