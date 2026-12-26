'use client';

import {
  Archive,
  CheckCircle2,
  GitBranch,
  GitFork,
  Scale,
  Tag,
  Tags,
} from 'lucide-react';
import {
  formatLicenseLabel,
  formatReleaseLabel,
  type RepoHealth,
} from '@/lib/repo-health';
import { formatDate, getRelativeTime } from '@/utils/format';

export interface RepoHealthCarrier {
  name: string;
  health?: RepoHealth | null;
  license?: { key?: string | null; name?: string | null; spdx_id?: string | null } | null;
  topics?: string[];
  archived?: boolean;
  fork?: boolean;
  default_branch?: string;
}

/**
 * Read the grouped `health` object from the API, falling back to the raw
 * GitHub fields so older cached responses still render something sensible.
 */
export function resolveRepoHealth(repo: RepoHealthCarrier): RepoHealth {
  if (repo.health) {
    return {
      ...repo.health,
      topics: Array.isArray(repo.health.topics) ? repo.health.topics : [],
    };
  }
  const licenseName = repo.license?.name ?? repo.license?.key ?? null;
  return {
    license: licenseName
      ? {
          key: repo.license?.key ?? licenseName,
          name: licenseName,
          spdxId:
            repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION'
              ? repo.license.spdx_id
              : null,
        }
      : null,
    topics: Array.isArray(repo.topics) ? repo.topics : [],
    archived: repo.archived === true,
    fork: repo.fork === true,
    defaultBranch: repo.default_branch || 'unknown',
    latestRelease: null,
    releaseStatus: 'unavailable',
  };
}

const MAX_VISIBLE_TOPICS = 8;

function badgeClass(tone: 'neutral' | 'warn' | 'good' | 'accent'): string {
  switch (tone) {
    case 'warn':
      return 'border-amber-500/40 dark:border-amber-400/30 bg-amber-400/10 text-amber-800 dark:text-amber-300';
    case 'good':
      return 'border-emerald-500/40 dark:border-emerald-400/30 bg-emerald-400/10 text-emerald-800 dark:text-emerald-300';
    case 'accent':
      return 'border-indigo-500/40 dark:border-indigo-400/30 bg-indigo-400/10 text-indigo-700 dark:text-indigo-300';
    default:
      return 'border-border dark:border-white/10 bg-muted/60 dark:bg-white/5 text-muted-foreground';
  }
}

/** Compact badges for license, archived/fork status, default branch and latest release. */
export function RepoHealthBadges({ health }: { health: RepoHealth }) {
  const releaseLabel = formatReleaseLabel(health);
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Repository health badges">
      <li
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(
          health.license ? 'good' : 'warn'
        )}`}
        title={health.license?.name ?? 'No license detected'}
      >
        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
        {formatLicenseLabel(health.license)}
      </li>
      <li
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(
          health.archived ? 'warn' : 'good'
        )}`}
      >
        {health.archived ? (
          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {health.archived ? 'Archived' : 'Active'}
      </li>
      {health.fork && (
        <li
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(
            'neutral'
          )}`}
        >
          <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
          Fork
        </li>
      )}
      <li
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(
          'neutral'
        )}`}
      >
        <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
        {health.defaultBranch}
      </li>
      <li
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeClass(
          health.latestRelease ? 'accent' : 'neutral'
        )}`}
        title={
          health.latestRelease?.publishedAt
            ? `Published ${formatDate(health.latestRelease.publishedAt)}`
            : undefined
        }
      >
        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
        {releaseLabel}
      </li>
    </ul>
  );
}

function TopicList({ topics }: { topics: string[] }) {
  if (topics.length === 0) {
    return <span className="text-muted-foreground">No topics</span>;
  }
  const visible = topics.slice(0, MAX_VISIBLE_TOPICS);
  const hidden = topics.length - visible.length;
  return (
    <span className="flex flex-wrap justify-center gap-1.5">
      {visible.map((topic) => (
        <span
          key={topic}
          className="rounded-full border border-sky-500/30 dark:border-sky-400/20 bg-sky-400/10 px-2 py-0.5 text-xs text-sky-800 dark:text-sky-300"
        >
          {topic}
        </span>
      ))}
      {hidden > 0 && (
        <span className="text-xs text-muted-foreground" title={topics.slice(MAX_VISIBLE_TOPICS).join(', ')}>
          +{hidden} more
        </span>
      )}
    </span>
  );
}

function ReleaseCell({ health }: { health: RepoHealth }) {
  if (!health.latestRelease) {
    return <span className="text-muted-foreground">{formatReleaseLabel(health)}</span>;
  }
  const { tag, name, publishedAt, url } = health.latestRelease;
  const label = formatReleaseLabel(health);
  return (
    <span className="flex flex-col items-center gap-0.5">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
        >
          {label}
        </a>
      ) : (
        <span className="font-semibold">{label}</span>
      )}
      {name && name !== tag && <span className="text-xs text-muted-foreground line-clamp-1">{name}</span>}
      {publishedAt && (
        <span className="text-xs text-muted-foreground" title={formatDate(publishedAt)}>
          {getRelativeTime(publishedAt)}
        </span>
      )}
    </span>
  );
}

interface HealthRow {
  key: string;
  label: string;
  icon: React.ReactNode;
  render: (health: RepoHealth) => React.ReactNode;
}

const ROWS: HealthRow[] = [
  {
    key: 'license',
    label: 'License',
    icon: <Scale className="h-4 w-4 text-emerald-400" aria-hidden="true" />,
    render: (h) =>
      h.license ? (
        <span title={h.license.name}>{formatLicenseLabel(h.license)}</span>
      ) : (
        <span className="text-amber-800 dark:text-amber-300">No license</span>
      ),
  },
  {
    key: 'status',
    label: 'Status',
    icon: <Archive className="h-4 w-4 text-amber-400" aria-hidden="true" />,
    render: (h) =>
      h.archived ? (
        <span className="text-amber-800 dark:text-amber-300">Archived (read-only)</span>
      ) : (
        <span className="text-emerald-800 dark:text-emerald-300">Active</span>
      ),
  },
  {
    key: 'fork',
    label: 'Repository type',
    icon: <GitFork className="h-4 w-4 text-sky-400" aria-hidden="true" />,
    render: (h) => (h.fork ? 'Fork' : 'Source repository'),
  },
  {
    key: 'branch',
    label: 'Default branch',
    icon: <GitBranch className="h-4 w-4 text-purple-400" aria-hidden="true" />,
    render: (h) => <code className="text-xs">{h.defaultBranch}</code>,
  },
  {
    key: 'release',
    label: 'Latest release',
    icon: <Tag className="h-4 w-4 text-indigo-400" aria-hidden="true" />,
    render: (h) => <ReleaseCell health={h} />,
  },
  {
    key: 'topics',
    label: 'Topics',
    icon: <Tags className="h-4 w-4 text-sky-400" aria-hidden="true" />,
    render: (h) => <TopicList topics={h.topics} />,
  },
];

/** Side-by-side health comparison of two repositories. */
export function RepoHealthComparison({
  repoA,
  repoB,
}: {
  repoA: RepoHealthCarrier;
  repoB: RepoHealthCarrier;
}) {
  const healthA = resolveRepoHealth(repoA);
  const healthB = resolveRepoHealth(repoB);

  return (
    <section
      className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6"
      aria-labelledby="repo-health-heading"
    >
      <h3 id="repo-health-heading" className="text-lg font-bold mb-6">
        Repository Health Comparison
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border dark:border-white/10 text-xs uppercase tracking-wide text-muted-foreground">
              <th scope="col" className="py-2 pr-4 text-left font-semibold text-indigo-700 dark:text-indigo-300 break-all">
                {repoA.name}
              </th>
              <th scope="col" className="py-2 px-4 text-center font-semibold">
                Signal
              </th>
              <th scope="col" className="py-2 pl-4 text-right font-semibold text-purple-700 dark:text-purple-300 break-all">
                {repoB.name}
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} className="border-b border-border/60 dark:border-white/5 last:border-0">
                <td className="py-3 pr-4 text-left align-middle w-2/5">{row.render(healthA)}</td>
                <th scope="row" className="py-3 px-4 text-center align-middle font-medium text-muted-foreground whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    {row.icon}
                    {row.label}
                  </span>
                </th>
                <td className="py-3 pl-4 text-right align-middle w-2/5">
                  <span className="inline-flex justify-end">{row.render(healthB)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Skeleton placeholder matching the health comparison section while loading. */
export function RepoHealthSkeleton() {
  return (
    <div
      className="rounded-2xl border border-border dark:border-white/10 bg-card/50 backdrop-blur-sm p-6 animate-pulse"
      aria-hidden="true"
      data-testid="repo-health-skeleton"
    >
      <div className="h-5 w-56 rounded bg-muted mb-6" />
      <div className="space-y-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="flex items-center justify-between gap-6">
            <div className="h-4 w-24 rounded bg-muted" />
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-4 w-24 rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Skeleton placeholder for the two repository summary cards while loading. */
export function RepoSummarySkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-hidden="true">
      {[1, 2].map((i) => (
        <div
          key={i}
          className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6 animate-pulse"
        >
          <div className="h-6 w-32 rounded bg-muted mb-2" />
          <div className="h-3 w-40 rounded bg-muted mb-4" />
          <div className="h-3 w-full rounded bg-muted mb-4" />
          <div className="flex flex-wrap gap-2 mb-4">
            {[1, 2, 3, 4].map((j) => (
              <div key={j} className="h-6 w-20 rounded-full bg-muted" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-border/60 dark:border-white/5 pt-4">
            {[1, 2, 3, 4].map((j) => (
              <div key={j} className="h-4 w-24 rounded bg-muted" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
