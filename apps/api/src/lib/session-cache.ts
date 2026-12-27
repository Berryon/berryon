/**
 * Short-TTL server-side session cache keyed by Better Auth session cookie value.
 * Eliminates repeated Postgres `session JOIN user` roundtrips during request bursts
 * while supporting immediate invalidation on sign-out, ban, and session revocation.
 */

const SESSION_CACHE_TTL_MS = 5_000;
const SESSION_CACHE_MAX_ENTRIES = 2_000;

interface CachedSessionEntry<T> {
  value: T;
  userId: string;
  expiresAt: number;
}

const sessionCache = new Map<string, CachedSessionEntry<unknown>>();

export function extractSessionCookieKey(headers: Headers): string | null {
  const cookieHeader = headers.get("cookie");
  if (!cookieHeader) return null;
  // Match Better Auth session token cookies (standard or __Secure- prefixed).
  const match = cookieHeader.match(/(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/);
  return match?.[1] ?? null;
}

export function getCachedSession<T>(cookieKey: string): T | undefined {
  const entry = sessionCache.get(cookieKey);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    sessionCache.delete(cookieKey);
    return undefined;
  }
  return entry.value as T;
}

export function setCachedSession<T>(cookieKey: string, userId: string, value: T): void {
  if (sessionCache.size >= SESSION_CACHE_MAX_ENTRIES) {
    // Evict oldest entry (Map preserves insertion order).
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey !== undefined) sessionCache.delete(oldestKey);
  }
  sessionCache.set(cookieKey, {
    value,
    userId,
    expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
  });
}

export function invalidateSessionCookieKey(cookieKey: string): void {
  sessionCache.delete(cookieKey);
}

export function invalidateSessionCacheForUser(userId: string): void {
  for (const [key, entry] of sessionCache.entries()) {
    if (entry.userId === userId) {
      sessionCache.delete(key);
    }
  }
}

export function invalidateSessionTokenCache(): void {
  sessionCache.clear();
}
