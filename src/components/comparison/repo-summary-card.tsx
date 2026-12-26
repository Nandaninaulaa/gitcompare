'use client';

import {
  AlertCircle,
  ExternalLink,
  Eye,
  FileCode,
  GitFork,
  HardDrive,
  Star,
  Users,
} from 'lucide-react';
import { RepoHealthBadges, resolveRepoHealth } from '@/components/comparison/repo-health';
import type { RepoHealth } from '@/lib/repo-health';
import {
  computeLanguageBreakdown,
  formatRepoSize,
  safeExternalUrl,
} from '@/lib/repo-analytics';
import { formatNumber } from '@/utils/format';

export interface RepoContributor {
  login: string;
  avatar_url: string;
  contributions: number;
  html_url?: string;
}

export interface RepoDetails {
  name: string;
  full_name: string;
  html_url?: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  watchers_count: number;
  subscribers_count?: number;
  open_issues_count: number;
  size: number;
  language: string | null;
  contributorCount: number;
  topContributors?: RepoContributor[];
  languageBreakdown: Record<string, number>;
  license?: { key?: string | null; name?: string | null; spdx_id?: string | null } | null;
  topics?: string[];
  archived?: boolean;
  fork?: boolean;
  default_branch?: string;
  health?: RepoHealth | null;
}

interface RepoSummaryCardProps {
  repo: RepoDetails;
  accent: 'indigo' | 'purple';
}

export function RepoSummaryCard({ repo, accent }: RepoSummaryCardProps) {
  const accentText =
    accent === 'indigo'
      ? 'text-indigo-700 dark:text-indigo-300'
      : 'text-purple-700 dark:text-purple-300';
  const accentIcon = accent === 'indigo' ? 'text-indigo-500 dark:text-indigo-400' : 'text-purple-500 dark:text-purple-400';
  const repoHref = safeExternalUrl(repo.html_url);

  return (
    <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-bold truncate">
            {repoHref ? (
              <a
                href={repoHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <span className="truncate">{repo.name}</span>
                <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ) : (
              repo.name
            )}
          </h2>
          {repoHref ? (
            <a
              href={repoHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`text-xs font-semibold mb-3 inline-block hover:underline ${accentText}`}
            >
              {repo.full_name}
            </a>
          ) : (
            <p className={`text-xs font-semibold mb-3 ${accentText}`}>{repo.full_name}</p>
          )}
        </div>
      </div>

      {repo.description && (
        <p className="text-sm text-muted-foreground line-clamp-3 mb-4 leading-relaxed">
          {repo.description}
        </p>
      )}

      <div className="grid grid-cols-2 gap-4 border-t border-border/60 dark:border-white/5 pt-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Star className="h-4 w-4 text-amber-500 dark:text-yellow-400 shrink-0" />
          <span>{formatNumber(repo.stargazers_count)} stars</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <GitFork className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <span>{formatNumber(repo.forks_count)} forks</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Eye className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
          <span>{formatNumber(repo.subscribers_count ?? repo.watchers_count)} watchers</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{formatNumber(repo.open_issues_count)} open issues</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <HardDrive className={`h-4 w-4 shrink-0 ${accentIcon}`} />
          <span>{formatRepoSize(repo.size)}</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className={`h-4 w-4 shrink-0 ${accentIcon}`} />
          <span>{formatNumber(repo.contributorCount)} contributors</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground col-span-2">
          <FileCode className={`h-4 w-4 shrink-0 ${accentIcon}`} />
          <span>Primary Language: {repo.language || 'None'}</span>
        </div>
      </div>

      <RepoHealthBadges health={resolveRepoHealth(repo)} />
    </div>
  );
}

interface RepoBreakdownPanelsProps {
  repoA: RepoDetails;
  repoB: RepoDetails;
}

export function RepoBreakdownPanels({ repoA, repoB }: RepoBreakdownPanelsProps) {
  const renderLanguages = (repo: RepoDetails) => {
    const shares = computeLanguageBreakdown(repo.languageBreakdown);
    if (shares.length === 0) {
      return <p className="text-xs text-muted-foreground">No language breakdown available.</p>;
    }
    return (
      <div className="space-y-3">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/60 dark:bg-white/5">
          {shares.map((lang) => (
            <div
              key={lang.name}
              style={{ width: `${Math.max(lang.percentage, 1)}%`, backgroundColor: lang.color }}
              title={`${lang.name}: ${lang.percentage}%`}
            />
          ))}
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          {shares.map((lang) => (
            <li key={lang.name} className="flex items-center justify-between gap-2 min-w-0">
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: lang.color }}
                />
                <span className="truncate text-foreground">{lang.name}</span>
              </span>
              <span className="text-muted-foreground shrink-0">{lang.percentage}%</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const renderContributors = (repo: RepoDetails) => {
    const list = repo.topContributors ?? [];
    if (list.length === 0) {
      return <p className="text-xs text-muted-foreground">No contributor data available.</p>;
    }
    return (
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {list.slice(0, 6).map((person) => {
          const href = safeExternalUrl(
            person.html_url || `https://github.com/${encodeURIComponent(person.login)}`,
          );
          const inner = (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={person.avatar_url}
                alt={person.login}
                className="h-7 w-7 rounded-full border border-border dark:border-white/10 shrink-0"
              />
              <span className="truncate text-xs font-medium text-foreground">{person.login}</span>
              <span className="ml-auto text-xs text-muted-foreground shrink-0">
                {formatNumber(person.contributions)}
              </span>
            </>
          );
          return (
            <li key={person.login}>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-lg border border-border/60 dark:border-white/5 bg-muted/40 dark:bg-white/5 px-2.5 py-1.5 hover:bg-muted dark:hover:bg-white/10 transition-colors"
                >
                  {inner}
                </a>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-border/60 dark:border-white/5 bg-muted/40 dark:bg-white/5 px-2.5 py-1.5">
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Languages · {repoA.name}</h3>
          {renderLanguages(repoA)}
        </div>
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Languages · {repoB.name}</h3>
          {renderLanguages(repoB)}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Top Contributors · {repoA.name}</h3>
          {renderContributors(repoA)}
        </div>
        <div className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
          <h3 className="text-sm font-bold mb-4">Top Contributors · {repoB.name}</h3>
          {renderContributors(repoB)}
        </div>
      </div>
    </>
  );
}
