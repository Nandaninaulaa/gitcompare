import { LANGUAGE_COLORS } from '@/utils/constants';

export interface LanguageShare {
  name: string;
  bytes: number;
  percentage: number;
  color: string;
}

/**
 * Formats GitHub's repository `size` field (reported in kilobytes) into a
 * readable KB / MB / GB string.
 */
export function formatRepoSize(sizeKb: number): string {
  if (!Number.isFinite(sizeKb) || sizeKb <= 0) {
    return '0 KB';
  }
  if (sizeKb >= 1_048_576) {
    return `${(sizeKb / 1_048_576).toFixed(1).replace(/\.0$/, '')} GB`;
  }
  if (sizeKb >= 1_024) {
    return `${(sizeKb / 1_024).toFixed(1).replace(/\.0$/, '')} MB`;
  }
  return `${Math.round(sizeKb).toLocaleString()} KB`;
}

/**
 * Converts a GitHub language-bytes map into sorted percentage shares using
 * `LANGUAGE_COLORS`. Entries beyond `limit` are aggregated into "Other".
 */
export function computeLanguageBreakdown(
  breakdown: Record<string, number> | null | undefined,
  limit = 6,
): LanguageShare[] {
  if (!breakdown || typeof breakdown !== 'object') {
    return [];
  }
  const positive = Object.entries(breakdown).filter(
    ([, bytes]) => typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0,
  );
  const totalBytes = positive.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (totalBytes <= 0) {
    return [];
  }

  positive.sort((a, b) => b[1] - a[1]);

  const maxItems = Math.max(1, limit);
  const visible =
    positive.length > maxItems ? positive.slice(0, maxItems - 1) : positive;
  const remainderBytes =
    positive.length > maxItems
      ? positive.slice(maxItems - 1).reduce((sum, [, bytes]) => sum + bytes, 0)
      : 0;

  const shares: LanguageShare[] = visible.map(([name, bytes]) => ({
    name,
    bytes,
    percentage: Number(((bytes / totalBytes) * 100).toFixed(1)),
    color: LANGUAGE_COLORS[name] || LANGUAGE_COLORS.default,
  }));

  if (remainderBytes > 0) {
    shares.push({
      name: 'Other',
      bytes: remainderBytes,
      percentage: Number(((remainderBytes / totalBytes) * 100).toFixed(1)),
      color: LANGUAGE_COLORS.default,
    });
  }

  return shares;
}

/**
 * Allows only http/https URLs before rendering external GitHub links.
 */
export function safeExternalUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string' || !url.trim()) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
