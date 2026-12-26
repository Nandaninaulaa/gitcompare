export const COMPARISON_HISTORY_KEY = 'gitcompare:comparison-history:v1';
export const HISTORY_LIMIT = 5;

export type ComparisonHistoryEntry = {
  userA: string;
  userB: string;
  comparedAt: string;
};

function isEntry(value: unknown): value is ComparisonHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<ComparisonHistoryEntry>;
  const username = /^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;
  return typeof entry.userA === 'string' && entry.userA.length <= 39 && username.test(entry.userA)
    && typeof entry.userB === 'string' && entry.userB.length <= 39 && username.test(entry.userB)
    && entry.userA.toLowerCase() !== entry.userB.toLowerCase()
    && typeof entry.comparedAt === 'string' && Number.isFinite(Date.parse(entry.comparedAt));
}

export function addComparisonHistory(
  entries: ComparisonHistoryEntry[], entry: ComparisonHistoryEntry,
): ComparisonHistoryEntry[] {
  if (!isEntry(entry)) return entries.slice(0, HISTORY_LIMIT);
  const samePair = (other: ComparisonHistoryEntry) => {
    const a = [other.userA.toLowerCase(), other.userB.toLowerCase()].sort();
    const b = [entry.userA.toLowerCase(), entry.userB.toLowerCase()].sort();
    return a[0] === b[0] && a[1] === b[1];
  };
  return [entry, ...entries.filter(item => !samePair(item))].slice(0, HISTORY_LIMIT);
}

export function readComparisonHistory(): ComparisonHistoryEntry[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(COMPARISON_HISTORY_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(isEntry).slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function saveComparisonHistory(userA: string, userB: string): void {
  try {
    const entries = addComparisonHistory(readComparisonHistory(), {
      userA, userB, comparedAt: new Date().toISOString(),
    });
    window.localStorage.setItem(COMPARISON_HISTORY_KEY, JSON.stringify(entries));
    window.dispatchEvent(new Event('gitcompare-history-changed'));
  } catch {
    // Comparisons remain available when browser storage is blocked or full.
  }
}

export function comparisonHistoryHref(entry: ComparisonHistoryEntry): string {
  return '/compare?' + new URLSearchParams({ user1: entry.userA, user2: entry.userB }).toString();
}
