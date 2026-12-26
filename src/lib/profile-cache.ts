const CACHE_TTL_SECONDS = 300;
const CACHE_VERSION = 'v2';
const REDIS_TIMEOUT_MS = 2_000;

function getRedisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) return null;

  return { url: url.replace(/\/+$/, ''), token };
}

async function redisCommand(command: string[]): Promise<unknown> {
  const config = getRedisConfig();
  if (!config) return null;

  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      cache: 'no-store',
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });

    if (!response.ok) {
      console.warn(
        `Redis cache request failed with status ${response.status}; continuing without cache.`
      );
      return null;
    }

    const data = await response.json();
    return data?.result ?? null;
  } catch (error) {
    // Cache failures must never prevent GitHub API requests.
    console.warn(
      'Redis cache request failed; continuing without cache.',
      error instanceof Error ? error.name : 'Unknown error'
    );
    return null;
  }
}

export function getProfileCacheKey(username: string): string {
  const scope = process.env.GITHUB_TOKEN?.trim() ? 'authenticated' : 'anonymous';
  const normalizedUsername = username.trim().toLowerCase();

  return `gitcompare:profile:${CACHE_VERSION}:${scope}:${encodeURIComponent(normalizedUsername)}`;
}

export async function getCachedProfile<T>(key: string): Promise<T | null> {
  const result = await redisCommand(['GET', key]);

  if (typeof result !== 'string') return null;

  try {
    return JSON.parse(result) as T;
  } catch {
    return null;
  }
}

export async function setCachedProfile<T>(
  key: string,
  profile: T,
): Promise<void> {
  await redisCommand([
    'SET',
    key,
    JSON.stringify(profile),
    'EX',
    String(CACHE_TTL_SECONDS),
  ]);
}
