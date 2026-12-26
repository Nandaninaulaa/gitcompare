import { describe, expect, it } from 'vitest';
import {
  buildLanguageChartSlices,
  formatLanguageTooltipLabel,
} from './language-chart-data';
import type { LanguageBreakdown } from '@/types/github';

function makeLang(name: string, count: number, percentage: number, color = '#3178c6'): LanguageBreakdown {
  return { name, bytes: count, count, percentage, color };
}

describe('buildLanguageChartSlices', () => {
  it('returns an empty array when there are no detected languages', () => {
    expect(buildLanguageChartSlices([])).toEqual([]);
  });

  it('keeps up to 5 languages without adding an Other slice', () => {
    const langs = [
      makeLang('TypeScript', 5, 50),
      makeLang('Python', 2, 20),
      makeLang('Go', 1, 10),
      makeLang('Rust', 1, 10),
      makeLang('CSS', 1, 10),
    ];

    const slices = buildLanguageChartSlices(langs);
    expect(slices).toHaveLength(5);
    expect(slices.map((s) => s.name)).toEqual(['TypeScript', 'Python', 'Go', 'Rust', 'CSS']);
    expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(100);
  });

  it('aggregates languages beyond the top 5 into an Other slice with summed count and percentage', () => {
    const langs = [
      makeLang('TypeScript', 8, 40),
      makeLang('Python', 4, 20),
      makeLang('Go', 3, 15),
      makeLang('Rust', 2, 10),
      makeLang('CSS', 1, 5),
      makeLang('HTML', 1, 5),
      makeLang('Shell', 1, 5),
    ];

    const slices = buildLanguageChartSlices(langs);
    expect(slices).toHaveLength(6);
    expect(slices[5]).toEqual({
      name: 'Other',
      value: 10,
      count: 2,
      color: '#6b7280',
    });
    expect(slices.reduce((sum, s) => sum + s.value, 0)).toBe(100);
  });

  it('falls back to legacy bytes count when count is omitted', () => {
    const legacy: LanguageBreakdown[] = [
      { name: 'TypeScript', bytes: 1, percentage: 100, color: '#3178c6' },
    ];
    const [slice] = buildLanguageChartSlices(legacy);
    expect(slice.count).toBe(1);
    expect(formatLanguageTooltipLabel(slice)).toBe('TypeScript: 100% (1 repo)');
  });

  it('formats plural repo counts in tooltip labels', () => {
    expect(
      formatLanguageTooltipLabel({
        name: 'TypeScript',
        value: 40,
        count: 8,
        color: '#3178c6',
      }),
    ).toBe('TypeScript: 40% (8 repos)');
  });
});
