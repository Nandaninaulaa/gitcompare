export function githubCacheHeaders(status: number): Record<string, string> {
  return { 'Cache-Control': status === 200 ? 'public, s-maxage=300, stale-while-revalidate=60' : 'no-store' };
}
