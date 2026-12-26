import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addToLeaderboard,
  clearLeaderboard,
  createLeaderboardEntry,
  getAnalytics,
  getLeaderboard,
  removeFromLeaderboard,
} from './analytics-service';
import { calculateDeveloperScore } from '@/utils/calculations';
import { makeLanguages, makeProfile } from '@/test/factories';
import type { LeaderboardEntry } from '@/types/analytics';

const strongProfile = () => makeProfile({
  user: { login: 'octo', followers: 500, public_repos: 80 },
  stats: {
    totalStars: 5000, totalForks: 900, totalContributions: 4000,
    totalPRs: 300, contributionStreak: 120, reposContributedTo: 40,
  },
  languages: makeLanguages(['TypeScript', 'Python', 'Go', 'Rust', 'Java']),
});

describe('getAnalytics', () => {
  it('returns the score, badges and the four insight cards', () => {
    const profile = strongProfile();
    const { score, badges, insights } = getAnalytics(profile);
    expect(score).toEqual(calculateDeveloperScore(profile));
    expect(badges).toHaveLength(10);
    expect(insights.map((i) => i.title)).toEqual([
      'Developer Score', 'Achievements', 'Top Language', 'Repo Quality',
    ]);
    expect(insights[0]).toMatchObject({ value: '100/100', trend: 'up' });
    expect(insights[2].value).toBe('TypeScript');
  });

  it('describes an empty profile as emerging with no language data', () => {
    const { insights } = getAnalytics(makeProfile());
    expect(insights[0]).toMatchObject({ value: '0/100', trend: 'neutral' });
    expect(insights[0].description).toContain('Emerging');
    expect(insights[1].value).toBe('0/10');
    expect(insights[2]).toMatchObject({ value: 'N/A', description: 'No language data' });
    expect(insights[3].trend).toBe('down'); // 0 stars per repo
  });

  it('repo quality trend follows stars-per-repo thresholds', () => {
    const quality = (stars: number, repos: number) =>
      getAnalytics(makeProfile({
        user: { public_repos: repos },
        stats: { totalStars: stars },
      })).insights[3];
    expect(quality(50, 10)).toMatchObject({ value: '5.0', trend: 'up' });
    expect(quality(10, 10)).toMatchObject({ value: '1.0', trend: 'neutral' });
    expect(quality(1, 10).trend).toBe('down');
    // public_repos = 0 must not divide by zero
    expect(quality(0, 0).value).toBe('0.0');
  });
});

describe('leaderboard entries', () => {
  it('createLeaderboardEntry snapshots the profile with its score', () => {
    const entry = createLeaderboardEntry(strongProfile());
    expect(entry).toMatchObject({
      username: 'octo',
      score: 100,
      stars: 5000,
      followers: 500,
      repos: 80,
      contributions: 4000,
    });
    expect(Number.isNaN(Date.parse(entry.addedAt))).toBe(false);
  });

  it('getLeaderboard is empty outside the browser (no window/localStorage)', () => {
    expect(getLeaderboard()).toEqual([]);
  });

  it('addToLeaderboard returns the entry sorted in, removeFromLeaderboard filters', () => {
    const entry = createLeaderboardEntry(strongProfile());
    expect(addToLeaderboard(entry)).toEqual([entry]);
    // Nothing persists without localStorage, so removal starts from empty here;
    // the browser path is covered by the same filter logic.
    expect(removeFromLeaderboard('octo')).toEqual([]);
  });
});


describe('leaderboard persistence in the browser', () => {
  const key = 'gitcompare_leaderboard';
  const entry = (username: string, score = 80): LeaderboardEntry => ({
    username, score, avatarUrl: 'https://example.com/avatar.png',
    stars: 20, followers: 10, repos: 5, contributions: 40,
    addedAt: '2026-12-25T00:00:00.000Z',
  });
  let stored: string | null;
  const storage = {
    getItem: vi.fn(() => stored),
    setItem: vi.fn((_key: string, value: string) => { stored = value; }),
    removeItem: vi.fn(() => { stored = null; }),
  };

  beforeEach(() => {
    stored = null;
    vi.clearAllMocks();
    vi.stubGlobal('window', { localStorage: storage });
    vi.stubGlobal('localStorage', storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('upserts without creating case variants, preserving score order', () => {
    const alice = entry('Alice', 60);
    const bob = entry('Bob', 75);
    expect(addToLeaderboard(alice)).toEqual([alice]);
    expect(addToLeaderboard(bob)).toEqual([bob, alice]);
    const refreshed = entry('ALICE', 90);
    expect(addToLeaderboard(refreshed)).toEqual([refreshed, bob]);
    expect(getLeaderboard()).toEqual([refreshed, bob]);
    expect(storage.setItem).toHaveBeenLastCalledWith(key, JSON.stringify([refreshed, bob]));
  });

  it('replaces all legacy case-duplicate rows for an upserted username', () => {
    const bob = entry('Bob');
    stored = JSON.stringify([entry('Alice'), entry('alice'), bob]);
    const updated = entry('ALICE', 95);
    expect(addToLeaderboard(updated)).toEqual([updated, bob]);
    expect(getLeaderboard()).toEqual([updated, bob]);
  });

  it('removes all case variants without removing other users', () => {
    const bob = entry('Bob');
    stored = JSON.stringify([entry('Alice'), entry('ALICE'), bob]);
    expect(removeFromLeaderboard('alice')).toEqual([bob]);
    expect(getLeaderboard()).toEqual([bob]);
  });

  it.each(['{', '{}', '"bad"', 'null', '3'])('recovers from invalid stored value %s', (value) => {
    stored = value;
    expect(getLeaderboard()).toEqual([]);
    const valid = entry('Alice');
    expect(addToLeaderboard(valid)).toEqual([valid]);
    expect(getLeaderboard()).toEqual([valid]);
  });

  it('keeps valid rows and discards malformed entries and fields', () => {
    const alice = entry('Alice');
    const bob = entry('Bob');
    stored = JSON.stringify([
      alice, null, {}, false, { ...alice, username: 42 },
      { ...alice, username: '   ' }, { ...alice, score: '90' },
      { ...alice, stars: null }, { ...alice, followers: '10' },
      { ...alice, repos: undefined }, { ...alice, contributions: false },
      { ...alice, avatarUrl: null }, { ...alice, addedAt: 123 }, bob,
    ]);
    expect(getLeaderboard()).toEqual([alice, bob]);
  });

  it('rejects non-finite numeric values parsed from JSON', () => {
    stored = JSON.stringify([entry('Alice')]).replace('"score":80', '"score":1e309');
    expect(getLeaderboard()).toEqual([]);
  });

  it('handles storage read failures safely', () => {
    storage.getItem.mockImplementationOnce(() => { throw new Error('Storage blocked'); });
    expect(getLeaderboard()).toEqual([]);
  });

  it('returns the updated in-memory result even if a write exceeds quota', () => {
    const bob = entry('Bob');
    const alice = entry('Alice', 95);
    stored = JSON.stringify([bob]);
    storage.setItem.mockImplementationOnce(() => { throw new Error('Quota exceeded'); });
    expect(addToLeaderboard(alice)).toEqual([alice, bob]);
    expect(getLeaderboard()).toEqual([bob]);
  });

  it('does not throw when saving a removal is blocked', () => {
    const bob = entry('Bob');
    stored = JSON.stringify([entry('Alice'), bob]);
    storage.setItem.mockImplementationOnce(() => { throw new Error('Storage blocked'); });
    expect(removeFromLeaderboard('alice')).toEqual([bob]);
  });

  it('clears saved entries normally and returns safely when removal is blocked', () => {
    stored = JSON.stringify([entry('Alice')]);
    expect(clearLeaderboard()).toEqual([]);
    expect(storage.removeItem).toHaveBeenCalledWith(key);
    expect(getLeaderboard()).toEqual([]);
    storage.removeItem.mockImplementationOnce(() => { throw new Error('Storage blocked'); });
    expect(clearLeaderboard()).toEqual([]);
  });
});
