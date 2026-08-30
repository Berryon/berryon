/**
 * Admin Middleware
 * Checks if the current user's email is in the ADMIN_EMAILS env var list.
 */

import type { Context, Next } from "hono";
import { isAdminEmail } from "../auth-admin-ids";
import { getSessionOrMock } from "../lib/mock-session";
import { errors } from "../lib/response";

export { getAdminEmails, isAdminEmail } from "../auth-admin-ids";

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
