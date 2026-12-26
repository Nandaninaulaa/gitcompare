import { describe, expect, it } from 'vitest';
import { LANGUAGE_COLORS } from '@/utils/constants';
import {
  computeLanguageBreakdown,
  formatRepoSize,
  safeExternalUrl,
} from './repo-analytics';

describe('formatRepoSize', () => {
  it('handles zero, negative, and non-finite inputs', () => {
    expect(formatRepoSize(0)).toBe('0 KB');
    expect(formatRepoSize(-50)).toBe('0 KB');
    expect(formatRepoSize(Number.NaN)).toBe('0 KB');
  });

  it('formats KB, MB, and GB values cleanly', () => {
    expect(formatRepoSize(512)).toBe('512 KB');
    expect(formatRepoSize(2048)).toBe('2 MB');
    expect(formatRepoSize(1536)).toBe('1.5 MB');
    expect(formatRepoSize(2 * 1_048_576)).toBe('2 GB');
  });
});

describe('computeLanguageBreakdown', () => {
  it('returns empty list for missing, empty, or zero-byte maps', () => {
    expect(computeLanguageBreakdown(undefined)).toEqual([]);
    expect(computeLanguageBreakdown({})).toEqual([]);
    expect(computeLanguageBreakdown({ TypeScript: 0, CSS: -10 })).toEqual([]);
  });

  it('sorts languages descending, maps colors, and converts bytes to percentages', () => {
    const result = computeLanguageBreakdown({ CSS: 250, TypeScript: 750 });
    expect(result).toEqual([
      { name: 'TypeScript', bytes: 750, percentage: 75, color: LANGUAGE_COLORS.TypeScript },
      { name: 'CSS', bytes: 250, percentage: 25, color: LANGUAGE_COLORS.CSS },
    ]);
  });

  it('aggregates languages past limit into Other with fallback color', () => {
    const result = computeLanguageBreakdown(
      {
        TypeScript: 500,
        JavaScript: 200,
        CSS: 150,
        HTML: 100,
        UnknownLang: 50,
      },
      4,
    );
    expect(result).toHaveLength(4);
    expect(result[3]).toEqual({
      name: 'Other',
      bytes: 150,
      percentage: 15,
      color: LANGUAGE_COLORS.default,
    });
  });
});

describe('safeExternalUrl', () => {
  it('permits http/https URLs and rejects unsafe schemes', () => {
    expect(safeExternalUrl('https://github.com/facebook/react')).toBe('https://github.com/facebook/react');
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('not-a-url')).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});
