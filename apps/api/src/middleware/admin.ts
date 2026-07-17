/**
 * Admin Middleware
 * Checks if the current user's email is in the ADMIN_EMAILS env var list.
 */

import type { Context, Next } from "hono";
import { getSessionOrMock } from "../lib/mock-session";
import { errors } from "../lib/response";

/**
 * Parse ADMIN_EMAILS env var into a Set of lowercase emails.
 */
export function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || "";
  if (!raw.trim()) return new Set();
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Check if an email is in the admin list.
 */
export function isAdminEmail(email: string): boolean {
  return getAdminEmails().has(email.toLowerCase());
}

/**
 * Middleware that requires admin access.
 * Returns 401 if not authenticated, 403 if not admin.
 */
export async function requireAdmin(c: Context, next: Next) {
  const session = await getSessionOrMock(c);
  if (!session) {
    return errors.unauthorized(c);
  }

  if (!isAdminEmail(session.user.email)) {
    return errors.forbidden(c, "Admin access required");
  }

  await next();
}
