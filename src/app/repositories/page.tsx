'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Check, GitCompare, Link2, Search, X } from 'lucide-react';
import { ChartSkeleton } from '@/components/shared/loading-skeleton';
import { ErrorState } from '@/components/shared/error-state';
import {
  RepoHealthComparison,
  RepoHealthSkeleton,
  RepoSummarySkeleton,
} from '@/components/comparison/repo-health';
import {
  RepoBreakdownPanels,
  RepoSummaryCard,
  type RepoDetails,
} from '@/components/comparison/repo-summary-card';

function RepositoriesCompareContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRepo1 = searchParams.get('repo1') ?? '';
  const initialRepo2 = searchParams.get('repo2') ?? '';

  const [repoAQuery, setRepoAQuery] = useState(initialRepo1);
  const [repoBQuery, setRepoBQuery] = useState(initialRepo2);
  const [lastQueries, setLastQueries] = useState<{ repoA: string; repoB: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [result, setResult] = useState<{ repoA: RepoDetails; repoB: RepoDetails } | null>(null);

  const repoARef = useRef<HTMLInputElement>(null);
  const repoBRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const hydratedKeyRef = useRef<string | null>(null);

  const runCompare = useCallback(
    async (rawA: string, rawB: string, syncUrl: boolean) => {
      setValidationError(null);
      setCopyError(null);

      const rA = rawA.trim();
      const rB = rawB.trim();

      if (!rA || !rB || !rA.includes('/') || !rB.includes('/')) {
        setValidationError('Please provide both repository links in owner/name format (e.g. facebook/react)');
        return;
      }

      if (rA.toLowerCase() === rB.toLowerCase()) {
        setValidationError('Please specify two different repositories to compare');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLastQueries({ repoA: rA, repoB: rB });
      setError(null);
      setResult(null);

      if (syncUrl) {
        const params = new URLSearchParams({ repo1: rA, repo2: rB });
        router.replace(`/repositories?${params.toString()}`, { scroll: false });
      }

      setLoading(true);

      try {
        const [resA, resB] = await Promise.all([
          fetch(`/api/github/repos?repo=${encodeURIComponent(rA)}`, { signal: controller.signal }),
          fetch(`/api/github/repos?repo=${encodeURIComponent(rB)}`, { signal: controller.signal }),
        ]);

        if (!resA.ok) {
          const data = await resA.json().catch(() => ({}));
          throw new Error(data.error || `Failed to fetch repository ${rA}`);
        }
        if (!resB.ok) {
          const data = await resB.json().catch(() => ({}));
          throw new Error(data.error || `Failed to fetch repository ${rB}`);
        }

        const [repoA, repoB]: [RepoDetails, RepoDetails] = await Promise.all([
          resA.json(),
          resB.json(),
        ]);

        if (!controller.signal.aborted) {
          setResult({ repoA, repoB });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'An error occurred during repo comparison');
        }
      } finally {
        if (abortRef.current === controller) {
          setLoading(false);
        }
      }
    },
    [router],
  );

  useEffect(() => {
    const pairKey = `${initialRepo1.trim().toLowerCase()}|${initialRepo2.trim().toLowerCase()}`;
    if (!initialRepo1.trim() || !initialRepo2.trim() || hydratedKeyRef.current === pairKey) {
      return;
    }
    hydratedKeyRef.current = pairKey;
    setRepoAQuery(initialRepo1);
    setRepoBQuery(initialRepo2);
    void runCompare(initialRepo1, initialRepo2, false);
  }, [initialRepo1, initialRepo2, runCompare]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const handleRepoAClear = () => {
    setRepoAQuery('');
    repoARef.current?.focus();
  };

  const handleRepoBClear = () => {
    setRepoBQuery('');
    repoBRef.current?.focus();
  };

  const handleCompare = (e: React.FormEvent) => {
    e.preventDefault();
    hydratedKeyRef.current = `${repoAQuery.trim().toLowerCase()}|${repoBQuery.trim().toLowerCase()}`;
    void runCompare(repoAQuery, repoBQuery, true);
  };

  const handleCopyShareLink = async () => {
    if (!result || typeof window === 'undefined') return;
    setCopyError(null);
    const params = new URLSearchParams({
      repo1: result.repoA.full_name,
      repo2: result.repoB.full_name,
    });
    const shareUrl = `${window.location.origin}/repositories?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError('Unable to copy link automatically. Please copy the URL from your address bar.');
    }
  };

  const chartData = result
    ? [
        { name: 'Stars', A: result.repoA.stargazers_count, B: result.repoB.stargazers_count },
        { name: 'Forks', A: result.repoA.forks_count, B: result.repoB.forks_count },
        {
          name: 'Watchers',
          A: result.repoA.subscribers_count ?? result.repoA.watchers_count,
          B: result.repoB.subscribers_count ?? result.repoB.watchers_count,
        },
        { name: 'Issues', A: result.repoA.open_issues_count, B: result.repoB.open_issues_count },
      ]
    : [];

  return (
    <div className="container mx-auto px-4 py-12 max-w-5xl">
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4">
          Compare{' '}
          <span className="bg-gradient-to-r from-indigo-500 to-purple-500 bg-clip-text text-transparent">
            Repositories
          </span>
        </h1>
        <p className="text-muted-foreground text-sm max-w-md mx-auto">
          Compare stars, forks, watchers, open issues, languages, contributors and repository health side by side.
        </p>
      </div>

      <div className="max-w-2xl mx-auto mb-12">
        <form onSubmit={handleCompare} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="relative flex items-center bg-card/50 backdrop-blur-md border border-border dark:border-white/10 rounded-xl px-4 py-3">
              <Search className="h-5 w-5 text-muted-foreground mr-3 shrink-0" />
              <label htmlFor="repository-a-search" className="sr-only">Repository A</label>
              <input
                id="repository-a-search"
                ref={repoARef}
                type="text"
                value={repoAQuery}
                onChange={(e) => setRepoAQuery(e.target.value)}
                placeholder="Repository A (owner/repo)"
                className="bg-transparent border-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2 w-full text-foreground placeholder-muted-foreground text-sm"
              />
              {repoAQuery.length > 0 && (
                <button
                  type="button"
                  onClick={handleRepoAClear}
                  aria-label="Clear repository A input"
                  className="ml-2 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="relative flex items-center bg-card/50 backdrop-blur-md border border-border dark:border-white/10 rounded-xl px-4 py-3">
              <Search className="h-5 w-5 text-muted-foreground mr-3 shrink-0" />
              <label htmlFor="repository-b-search" className="sr-only">Repository B</label>
              <input
                id="repository-b-search"
                ref={repoBRef}
                type="text"
                value={repoBQuery}
                onChange={(e) => setRepoBQuery(e.target.value)}
                placeholder="Repository B (owner/repo)"
                className="bg-transparent border-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2 w-full text-foreground placeholder-muted-foreground text-sm"
              />
              {repoBQuery.length > 0 && (
                <button
                  type="button"
                  onClick={handleRepoBClear}
                  aria-label="Clear repository B input"
                  className="ml-2 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          {validationError && (
            <p className="text-sm text-red-600 dark:text-red-400 text-center">{validationError}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-3.5 font-semibold text-white transition-all hover:shadow-lg hover:shadow-indigo-500/20 hover:-translate-y-0.5 disabled:opacity-60"
          >
            <GitCompare className="h-5 w-5" />
            {loading ? 'Analyzing...' : 'Compare Repositories'}
          </button>
        </form>
      </div>

      {loading && (
        <div className="space-y-8" role="status" aria-live="polite" aria-label="Loading repository comparison">
          <RepoSummarySkeleton />
          <RepoHealthSkeleton />
          <ChartSkeleton />
        </div>
      )}

      {!loading && error && (
        <ErrorState
          message={error}
          onRetry={() =>
            void runCompare(
              lastQueries?.repoA ?? repoAQuery,
              lastQueries?.repoB ?? repoBQuery,
              false,
            )
          }
        />
      )}

      {result && (
        <div className="space-y-8 animate-fade-in">
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border dark:border-white/10 bg-card/60 px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted dark:hover:bg-white/10 transition-colors"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              {copied ? 'Link copied' : 'Copy share link'}
            </button>
            {copyError && (
              <p className="text-xs text-red-600 dark:text-red-400">{copyError}</p>
            )}
          </div>

          {/* Side-by-side summaries */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <RepoSummaryCard repo={result.repoA} accent="indigo" />
            <RepoSummaryCard repo={result.repoB} accent="purple" />
          </div>

          {/* Language breakdown & top contributors */}
          <RepoBreakdownPanels repoA={result.repoA} repoB={result.repoB} />

          {/* Health signals: license, topics, archived/fork, default branch, latest release */}
          <RepoHealthComparison repoA={result.repoA} repoB={result.repoB} />

          {/* Recharts chart */}
          <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
            <h3 className="text-lg font-bold mb-6">Metrics Comparison Chart</h3>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--muted-foreground)' }} />
                  <YAxis tick={{ fill: 'var(--muted-foreground)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--popover)',
                      borderColor: 'var(--border)',
                      color: 'var(--popover-foreground)',
                      borderRadius: '8px',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="A" name={result.repoA.name} fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="B" name={result.repoB.name} fill="#a855f7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RepositoriesComparePage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-12 max-w-5xl space-y-8" role="status" aria-live="polite">
          <RepoSummarySkeleton />
          <RepoHealthSkeleton />
          <ChartSkeleton />
        </div>
      }
    >
      <RepositoriesCompareContent />
    </Suspense>
  );
}
