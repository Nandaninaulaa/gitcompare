/**
 * Pure helpers that turn GitHub REST payloads into the repository health
 * signals shown on the 2v2 repository comparison page: license, topics,
 * archived/fork status, default branch and the latest published release.
 *
 * These functions never touch the network, so they are easy to unit test and
 * safe to import from both the API route and client components.
 */

export interface RepoLicenseInfo {
  /** GitHub license key, e.g. "mit". */
  key: string;
  /** Human-readable license name, e.g. "MIT License". */
  name: string;
  /** SPDX identifier, or null when GitHub reports none / NOASSERTION. */
  spdxId: string | null;
}

export interface RepoReleaseInfo {
  tag: string;
  name: string | null;
  publishedAt: string | null;
  prerelease: boolean;
  url: string | null;
}

/**
 * - `found`: a latest published release was returned.
 * - `none`: the repository has no published releases (GitHub answered 404).
 * - `unavailable`: the release lookup failed for another reason.
 */
export type ReleaseStatus = 'found' | 'none' | 'unavailable';

export interface RepoHealth {
  license: RepoLicenseInfo | null;
  topics: string[];
  archived: boolean;
  fork: boolean;
  defaultBranch: string;
  latestRelease: RepoReleaseInfo | null;
  releaseStatus: ReleaseStatus;
}

/** Minimal shape of the repository fields read from `GET /repos/{owner}/{repo}`. */
export interface RepoHealthSource {
  license?: {
    key?: string | null;
    name?: string | null;
    spdx_id?: string | null;
  } | null;
  topics?: unknown;
  archived?: unknown;
  fork?: unknown;
  default_branch?: unknown;
}

/** Minimal shape of `GET /repos/{owner}/{repo}/releases/latest`. */
export interface ReleaseSource {
  tag_name?: unknown;
  name?: unknown;
  published_at?: unknown;
  created_at?: unknown;
  prerelease?: unknown;
  draft?: unknown;
  html_url?: unknown;
}

function cleanString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanDate(value: unknown): string | null {
  const text = cleanString(value);
  if (!text) return null;
  return Number.isNaN(Date.parse(text)) ? null : text;
}

export function normalizeLicense(license: RepoHealthSource['license']): RepoLicenseInfo | null {
  if (!license || typeof license !== 'object') return null;
  const key = cleanString(license.key);
  const name = cleanString(license.name);
  if (!key && !name) return null;
  const spdx = cleanString(license.spdx_id);
  return {
    key: key ?? (name as string).toLowerCase(),
    name: name ?? (key as string),
    spdxId: spdx && spdx.toUpperCase() !== 'NOASSERTION' ? spdx : null,
  };
}

export function normalizeTopics(topics: unknown): string[] {
  if (!Array.isArray(topics)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const topic of topics) {
    const text = cleanString(topic);
    if (!text) continue;
    const lowered = text.toLowerCase();
    if (seen.has(lowered)) continue;
    seen.add(lowered);
    result.push(lowered);
  }
  return result;
}

export function normalizeRelease(release: ReleaseSource | null | undefined): RepoReleaseInfo | null {
  if (!release || typeof release !== 'object') return null;
  // Drafts are never "latest", but guard anyway in case a caller passes one.
  if (release.draft === true) return null;
  const tag = cleanString(release.tag_name);
  if (!tag) return null;
  return {
    tag,
    name: cleanString(release.name),
    publishedAt: cleanDate(release.published_at) ?? cleanDate(release.created_at),
    prerelease: release.prerelease === true,
    url: cleanString(release.html_url),
  };
}

export function buildRepoHealth(
  repo: RepoHealthSource,
  release: ReleaseSource | null | undefined,
  releaseStatus?: ReleaseStatus
): RepoHealth {
  const latestRelease = normalizeRelease(release);
  let status: ReleaseStatus;
  if (latestRelease) {
    status = 'found';
  } else if (releaseStatus === 'unavailable') {
    status = 'unavailable';
  } else {
    status = 'none';
  }

  return {
    license: normalizeLicense(repo.license),
    topics: normalizeTopics(repo.topics),
    archived: repo.archived === true,
    fork: repo.fork === true,
    defaultBranch: cleanString(repo.default_branch) ?? 'unknown',
    latestRelease,
    releaseStatus: status,
  };
}

/** Short license label for badges: SPDX id, else name, else "No license". */
export function formatLicenseLabel(license: RepoLicenseInfo | null): string {
  if (!license) return 'No license';
  return license.spdxId ?? license.name;
}

/** Short release label: tag, "No releases", or "Unavailable". */
export function formatReleaseLabel(health: Pick<RepoHealth, 'latestRelease' | 'releaseStatus'>): string {
  if (health.latestRelease) {
    return health.latestRelease.prerelease
      ? `${health.latestRelease.tag} (pre-release)`
      : health.latestRelease.tag;
  }
  return health.releaseStatus === 'unavailable' ? 'Unavailable' : 'No releases';
}
