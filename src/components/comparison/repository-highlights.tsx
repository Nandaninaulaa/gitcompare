import type { UserProfile } from '@/types/comparison';
import { getProfileRepoScan, getRepositoryHighlights } from '@/utils/repository-highlights';
import { formatNumber } from '@/utils/format';

export function RepositoryHighlights({ profile }: { profile: UserProfile }) {
  const scan = getProfileRepoScan(profile);
  return (
    <section className="rounded-2xl border border-border dark:border-white/10 bg-card/30 backdrop-blur-md p-6">
      <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
        Repository Highlights
      </h3>
      <p className="mt-1 text-xs text-muted-foreground">@{profile.user.login}</p>
      {scan.reposTruncated && (
        <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
          Partial data: stats use {formatNumber(scan.reposScanned)} scanned repositories out of{' '}
          {formatNumber(profile.user.public_repos)} public repositories.
        </p>
      )}
      <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {getRepositoryHighlights(profile).map((item) => (
          <div key={item.label}>
            <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {item.label}
            </dt>
            <dd className="mt-1 break-words font-bold text-foreground">{item.value}</dd>
            <dd className="text-xs text-muted-foreground">{item.detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
