import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatAccountAge,
  formatDate,
  formatNumber,
  getAccountAge,
  getDaysBetween,
  getRelativeTime,
} from './format';

describe('formatNumber', () => {
  it('leaves numbers under 1K as-is', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(7)).toBe('7');
    expect(formatNumber(999)).toBe('999');
  });

  it('abbreviates thousands, dropping a trailing .0', () => {
    expect(formatNumber(1000)).toBe('1K');
    expect(formatNumber(1500)).toBe('1.5K');
    expect(formatNumber(12345)).toBe('12.3K');
    expect(formatNumber(999_499)).toBe('999.5K');
  });

  it('abbreviates millions, dropping a trailing .0', () => {
    expect(formatNumber(999_950)).toBe('1M');
    expect(formatNumber(999_999)).toBe('1M');
    expect(formatNumber(1_000_000)).toBe('1M');
    expect(formatNumber(2_500_000)).toBe('2.5M');
    expect(formatNumber(12_340_000)).toBe('12.3M');
  });

  it('handles negative numbers and non-finite inputs', () => {
    expect(formatNumber(-1_500)).toBe('-1.5K');
    expect(formatNumber(-999_950)).toBe('-1M');
    expect(formatNumber(-1_200_000)).toBe('-1.2M');
    expect(formatNumber(NaN)).toBe('NaN');
  });
});

describe('formatDate', () => {
  it('renders an ISO date in en-US short form', () => {
    expect(formatDate('2024-01-15T12:00:00Z')).toMatch(/Jan 1[45], 2024/);
    expect(formatDate('2026-12-19T12:00:00Z')).toMatch(/Dec 19, 2026/);
  });
});

describe('account age (fixed clock)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T12:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('computes years/months/days', () => {
    expect(getAccountAge('2024-01-15T12:00:00')).toEqual({ years: 2, months: 11, days: 4 });
    expect(formatAccountAge('2024-01-15T12:00:00')).toBe('2y 11m');
  });

  it('borrows days from the previous month when the day has not arrived yet', () => {
    vi.setSystemTime(new Date('2026-01-10T12:00:00'));
    expect(getAccountAge('2025-12-25T12:00:00')).toEqual({ years: 0, months: 0, days: 16 });
    expect(formatAccountAge('2025-12-25T12:00:00')).toBe('0m');
  });

  it('shows only months for accounts under a year old', () => {
    expect(formatAccountAge('2026-06-19T12:00:00')).toBe('6m');
  });
});

describe('getDaysBetween', () => {
  it('counts whole days regardless of argument order', () => {
    expect(getDaysBetween('2026-01-01', '2026-01-11')).toBe(10);
    expect(getDaysBetween('2026-01-11', '2026-01-01')).toBe(10);
  });

  it('is 0 for the same day and handles leap years', () => {
    expect(getDaysBetween('2026-05-05', '2026-05-05')).toBe(0);
    expect(getDaysBetween('2024-02-28', '2024-03-01')).toBe(2); // 2024 is a leap year
    expect(getDaysBetween('2025-02-28', '2025-03-01')).toBe(1);
  });
});

describe('getRelativeTime (fixed clock)', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  it('walks the just-now -> minutes -> hours -> days ladder', () => {
    expect(getRelativeTime(ago(30_000))).toBe('just now');
    expect(getRelativeTime(ago(5 * MIN))).toBe('5m ago');
    expect(getRelativeTime(ago(3 * HOUR))).toBe('3h ago');
    expect(getRelativeTime(ago(2 * DAY))).toBe('2d ago');
  });

  it('switches to months after 30 days and years after 365', () => {
    expect(getRelativeTime(ago(30 * DAY))).toBe('30d ago');
    expect(getRelativeTime(ago(45 * DAY))).toBe('1mo ago');
    expect(getRelativeTime(ago(365 * DAY))).toBe('12mo ago');
    expect(getRelativeTime(ago(400 * DAY))).toBe('1y ago');
    expect(getRelativeTime(ago(800 * DAY))).toBe('2y ago');
  });
});
