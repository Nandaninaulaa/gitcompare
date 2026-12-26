import { NextRequest, NextResponse } from 'next/server';
import { githubCacheHeaders } from '@/lib/github-cache-headers';
import { getRepoDetails, getRepoLanguages, getRepoContributors, getRepoContributorCount, getRepoLatestRelease } from '@/lib/github-api';
import { buildRepoHealth } from '@/lib/repo-health';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const repo = searchParams.get('repo'); // format: owner/repo

  if (!repo || !repo.includes('/')) {
    return NextResponse.json(
      { error: 'Repository parameter is required in owner/repo format' },
      { status: 400, headers: githubCacheHeaders(400) }
    );
  }

  const [owner, repoName] = repo.split('/');

  try {
    const [details, languages, contributors, contributorCount, latestRelease] = await Promise.all([
      getRepoDetails(owner, repoName),
      getRepoLanguages(owner, repoName),
      getRepoContributors(owner, repoName).catch(() => []),
      getRepoContributorCount(owner, repoName).catch(() => null),
      getRepoLatestRelease(owner, repoName),
    ]);

    const health = buildRepoHealth(details, latestRelease.release, latestRelease.status);

    return NextResponse.json({
      ...details,
      languageBreakdown: languages,
      contributorCount: contributorCount ?? contributors.length,
      topContributors: contributors.slice(0, 10),
      // Health signals are also exposed as a grouped object; the spread of
      // `details` above keeps the raw GitHub fields for existing consumers.
      health,
    }, { headers: githubCacheHeaders(200) });
  } catch (error) {
    console.error('Repo fetch error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch repository';
    const status = message.includes('Not found') ? 404 : message.includes('Rate limited') ? 429 : 500;
    return NextResponse.json({ error: message }, { status, headers: githubCacheHeaders(status) });
  }
}
