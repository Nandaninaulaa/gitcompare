import { describe, expect, it } from 'vitest';
import { makeProfile } from '@/test/factories';
import {
  getInsightWinnerBadge,
  getProfileRepoScan,
  getRepoScanInfo,
  getRepositoryHighlights,
} from './repository-highlights';

describe('repository scan metadata', () => {
  it('flags truncation when public repos exceed scanned repos', () => {
    expect(getRepoScanInfo(500, 640)).toEqual({ reposScanned: 500, reposTruncated: true });
  });

  it('does not flag complete or empty scans', () => {
    expect(getRepoScanInfo(12, 12)).toEqual({ reposScanned: 12, reposTruncated: false });
    expect(getRepoScanInfo(0, 0)).toEqual({ reposScanned: 0, reposTruncated: false });
  });

  it('derives scan info for older cached profiles', () => {
    const profile = makeProfile({ user: { public_repos: 3 } });
    profile.stats = { ...profile.stats, reposScanned: undefined as never };
    expect(getProfileRepoScan(profile)).toEqual({ reposScanned: 0, reposTruncated: true });
  });
});

describe('repository highlights', () => {
  it('formats top repos and numeric highlights', () => {
    const profile = makeProfile({
      stats: {
        mostStarredRepo: { name: 'popular', stars: 1200 },
        mostForkedRepo: { name: 'forked', forks: 45 },
        avgStarsPerRepo: 3.5,
        reposContributedTo: 8,
      },
    });
    expect(getRepositoryHighlights(profile)).toEqual([
      { label: 'Most starred repo', value: 'popular', detail: '1.2K stars' },
      { label: 'Most forked repo', value: 'forked', detail: '45 forks' },
      { label: 'Average stars per repo', value: '3.5', detail: 'Across scanned repositories' },
      { label: 'Repos contributed to', value: '8', detail: 'From contribution data' },
    ]);
  });

  it('uses clean empty states for null top repos and zero values', () => {
    const highlights = getRepositoryHighlights(makeProfile());
    expect(highlights[0].value).toBe('No repositories yet');
    expect(highlights[1].value).toBe('No repositories yet');
    expect(highlights[2].value).toBe('0');
    expect(highlights[3].detail).toBe('No contribution data');
  });
});

describe('insight winner badge', () => {
  it('maps A, B, and tie to labels and accents', () => {
    expect(getInsightWinnerBadge('A', 'ada', 'grace').label).toBe('@ada');
    expect(getInsightWinnerBadge('A', 'ada', 'grace').className).toContain('indigo');
    expect(getInsightWinnerBadge('B', 'ada', 'grace').label).toBe('@grace');
    expect(getInsightWinnerBadge('B', 'ada', 'grace').className).toContain('purple');
    expect(getInsightWinnerBadge('tie', 'ada', 'grace').label).toBe('Tie');
  });
});
