import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import { db } from "../db";
import { blockedIps } from "../db/schema";
import { getClientIp } from "../lib/rate-limit";
import { errors } from "../lib/response";

export async function rejectBlockedIp(c: Context, next: Next) {
  const path = c.req.path;
  if (path.startsWith("/api/admin/ip-blocks/") || path.startsWith("/api/webhooks/")) {
    return next();
  }

  const ipAddress = getClientIp(c.req.raw.headers);
  if (ipAddress === "unknown") return next();

  // ponytail: one indexed lookup per API request; move this to edge cache only if measured latency requires it.
  const [blocked] = await db
    .select({ ipAddress: blockedIps.ipAddress })
    .from(blockedIps)
    .where(eq(blockedIps.ipAddress, ipAddress))
    .limit(1);
  if (blocked) return errors.forbidden(c, "This IP address has been blocked");

  return next();
}
