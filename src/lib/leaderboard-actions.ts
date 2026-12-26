import { createLeaderboardEntry } from '@/services/analytics-service';
import type { LeaderboardEntry } from '@/types/analytics';
import type { UserProfile } from '@/types/comparison';

export const MAX_COMPARE_SELECTION = 2;

export function toggleCompareSelection(
  current: string[],
  username: string,
  max = MAX_COMPARE_SELECTION,
): string[] {
  const target = username.toLowerCase();
  const exists = current.some((u) => u.toLowerCase() === target);
  if (exists) {
    return current.filter((u) => u.toLowerCase() !== target);
  }
  if (current.length >= max) {
    return current;
  }
  return [...current, username];
}

export function pruneCompareSelection(
  selected: string[],
  validUsernames: string[],
): string[] {
  const validSet = new Set(validUsernames.map((u) => u.toLowerCase()));
  return selected.filter((u) => validSet.has(u.toLowerCase()));
}

export function buildComparePath(selected: string[]): string | null {
  if (selected.length !== MAX_COMPARE_SELECTION) {
    return null;
  }
  const params = new URLSearchParams({
    user1: selected[0],
    user2: selected[1],
  });
  return `/compare?${params.toString()}`;
}

export interface RefreshOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export async function fetchRefreshedLeaderboardEntry(
  username: string,
  options: RefreshOptions = {},
): Promise<LeaderboardEntry> {
  const fetchFn = options.fetchImpl ?? fetch;
  const res = await fetchFn(`/api/github/user?username=${encodeURIComponent(username)}`, {
    signal: options.signal,
  });

  if (!res.ok) {
    let message = `Failed to refresh @${username} (HTTP ${res.status})`;
    try {
      const payload = (await res.json()) as { error?: unknown };
      if (typeof payload?.error === 'string' && payload.error.trim()) {
        message = payload.error.trim();
      }
    } catch {
      // keep default HTTP status message
    }
    throw new Error(message);
  }

  const profile = (await res.json()) as UserProfile;
  if (!profile || !profile.user?.login || !profile.stats) {
    throw new Error(`Invalid profile payload returned for @${username}`);
  }
  return createLeaderboardEntry(profile);
}
