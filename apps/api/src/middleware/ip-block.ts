import type { Context, Next } from "hono";
import { db } from "../db";
import { blockedIps } from "../db/schema";
import { getClientIp } from "../lib/rate-limit";
import { errors } from "../lib/response";

const BLOCKED_IPS_CACHE_TTL_MS = 30_000;

let cachedBlockedIps: Set<string> | null = null;
let cacheExpiresAt = 0;
let inflightRefresh: Promise<Set<string>> | null = null;

export async function getBlockedIpSet(): Promise<Set<string>> {
  const now = Date.now();
  if (cachedBlockedIps && now < cacheExpiresAt) {
    return cachedBlockedIps;
  }
  if (!inflightRefresh) {
    inflightRefresh = db
      .select({ ipAddress: blockedIps.ipAddress })
      .from(blockedIps)
      .then((rows) => {
        const next = new Set(rows.map((row) => row.ipAddress));
        cachedBlockedIps = next;
        cacheExpiresAt = Date.now() + BLOCKED_IPS_CACHE_TTL_MS;
        return next;
      })
      .finally(() => {
        inflightRefresh = null;
      });
  }
  return inflightRefresh;
}

export function updateBlockedIpCache(ipAddress: string, blocked: boolean): void {
  if (!cachedBlockedIps) return;
  if (blocked) {
    cachedBlockedIps.add(ipAddress);
  } else {
    cachedBlockedIps.delete(ipAddress);
  }
}

export function resetBlockedIpsCache(): void {
  cachedBlockedIps = null;
  cacheExpiresAt = 0;
}

export async function rejectBlockedIp(c: Context, next: Next) {
  const path = c.req.path;
  if (path.startsWith("/api/admin/ip-blocks/") || path.startsWith("/api/webhooks/")) {
    return next();
  }

  const ipAddress = getClientIp(c.req.raw.headers);
  if (ipAddress === "unknown") return next();

  const blockedSet = await getBlockedIpSet();
  if (blockedSet.has(ipAddress)) return errors.forbidden(c, "This IP address has been blocked");

  return next();
}
