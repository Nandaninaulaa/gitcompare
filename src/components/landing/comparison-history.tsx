'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, History } from 'lucide-react';
import {
  comparisonHistoryHref,
  readComparisonHistory,
  COMPARISON_HISTORY_KEY,
  type ComparisonHistoryEntry,
} from '@/lib/comparison-history';

export function ComparisonHistory() {
  const [entries, setEntries] = useState<ComparisonHistoryEntry[]>([]);

  useEffect(() => {
    const refresh = () => setEntries(readComparisonHistory());
    const onStorage = (event: StorageEvent) => {
      if (event.key === COMPARISON_HISTORY_KEY || event.key === null) refresh();
    };
    refresh();
    window.addEventListener('storage', onStorage);
    window.addEventListener('gitcompare-history-changed', refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('gitcompare-history-changed', refresh);
    };
  }, []);

  return (
    <section aria-labelledby="comparison-history-title" className="mx-auto mb-16 w-full max-w-2xl text-left">
      <h2 id="comparison-history-title" className="mb-4 flex items-center gap-2 text-xl font-semibold">
        <History className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        Recent comparisons
      </h2>
      {entries.length === 0 ? (
        <p className="rounded-xl border border-border bg-card/60 p-4 text-sm text-muted-foreground">
          Your successful comparisons will appear here.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {entries.map((entry) => (
            <li key={comparisonHistoryHref(entry)}>
              <Link
                href={comparisonHistoryHref(entry)}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-4 transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                <span className="min-w-0 break-words text-sm font-medium">
                  {entry.userA} <span className="text-muted-foreground">vs</span> {entry.userB}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
