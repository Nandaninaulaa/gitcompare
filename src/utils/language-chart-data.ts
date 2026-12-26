import { LanguageBreakdown } from '@/types/github';

export interface LanguageChartSlice {
  name: string;
  value: number;
  count: number;
  color: string;
}

const OTHER_SLICE_COLOR = '#6b7280';

/**
 * Prepares up to `maxSlices` individual language slices and aggregates any
 * remaining languages into a single `Other` slice with summed percentage and repo count.
 */
export function buildLanguageChartSlices(
  languages: LanguageBreakdown[],
  maxSlices = 5,
): LanguageChartSlice[] {
  if (!Array.isArray(languages) || languages.length === 0 || maxSlices <= 0) {
    return [];
  }

  const toSlice = (lang: LanguageBreakdown): LanguageChartSlice => ({
    name: lang.name,
    value: lang.percentage,
    count: lang.count ?? lang.bytes,
    color: lang.color,
  });

  if (languages.length <= maxSlices) {
    return languages.map(toSlice);
  }

  const top = languages.slice(0, maxSlices).map(toSlice);
  const rest = languages.slice(maxSlices);
  const otherValue =
    Math.round(
      rest.reduce(
        (sum, lang) => sum + (Number.isFinite(lang.percentage) ? lang.percentage : 0),
        0,
      ) * 10,
    ) / 10;
  const otherCount = rest.reduce(
    (sum, lang) => sum + (lang.count ?? lang.bytes ?? 0),
    0,
  );

  if (otherValue > 0 || otherCount > 0) {
    top.push({
      name: 'Other',
      value: otherValue,
      count: otherCount,
      color: OTHER_SLICE_COLOR,
    });
  }

  return top;
}

export function formatLanguageTooltipLabel(slice: LanguageChartSlice): string {
  const unit = slice.count === 1 ? 'repo' : 'repos';
  return `${slice.name}: ${slice.value}% (${slice.count} ${unit})`;
}
