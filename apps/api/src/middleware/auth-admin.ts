import { eq } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { z } from "zod";
import { auth } from "../auth";
import { db } from "../db";
import { user } from "../db/schema";
import { appLogger } from "../lib/logger";
import { isAdminEmail } from "./admin";

const IMPERSONATE_PATH = "/api/auth/admin/impersonate-user";
const STOP_PATH = "/api/auth/admin/stop-impersonating";

const impersonateBodySchema = z.object({
  userId: z.string().min(1),
});

export type AuthAdminBrowserSession = {
  user: { id: string; email: string };
  session: { id: string; impersonatedBy?: string | null };
};

export type AuthAdminDependencies = {
  getBrowserSession(headers: Headers): Promise<AuthAdminBrowserSession | null>;
  findUserById(userId: string): Promise<{ id: string; email: string } | null>;
  logLifecycle(data: Record<string, unknown>, message: string): void;
};

function authError(c: Context, status: 400 | 401 | 403 | 404, code: string, message: string) {
  return c.json({ code, message }, status);
}

function getRequestIp(headers: Headers): string | undefined {
  return (
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || undefined
  );
}

function getLifecycleContext(headers: Headers) {
  return {
    ip: getRequestIp(headers),
    userAgent: headers.get("user-agent") || undefined,
  };
}

const productionDependencies: AuthAdminDependencies = {
  getBrowserSession: async (headers) => {
    const session = await auth.api.getSession({ headers });
    return session as AuthAdminBrowserSession | null;
  },
  findUserById: async (userId) => {
    const [targetUser] = await db
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.id, userId))
      .limit(1);
    return targetUser ?? null;
  },
  logLifecycle: (data, message) => appLogger.info(data, message),
};

export function createAuthAdminGuard(
  dependencies: AuthAdminDependencies = productionDependencies,
): MiddlewareHandler {
  return async (c, next) => {
    const path = c.req.path;
    if (c.req.method !== "POST" || (path !== IMPERSONATE_PATH && path !== STOP_PATH)) {
      return c.notFound();
    }

    if (path === STOP_PATH) {
      const currentSession = await dependencies.getBrowserSession(c.req.raw.headers);
      await next();

      const actorUserId = currentSession?.session.impersonatedBy;
      if (c.res.status < 400 && actorUserId) {
        dependencies.logLifecycle(
          {
            event: "admin_impersonation_stopped",
            actorUserId,
            targetUserId: currentSession.user.id,
            ...getLifecycleContext(c.req.raw.headers),
          },
          "admin impersonation stopped",
        );
      }
      return;
    }

    let body: unknown;
    try {
      body = await c.req.raw.clone().json();
    } catch {
      return authError(c, 400, "BAD_REQUEST", "Invalid request body");
    }

    const parsedBody = impersonateBodySchema.safeParse(body);
    if (!parsedBody.success) {
      return authError(c, 400, "BAD_REQUEST", "A target user is required");
    }

    const actorSession = await dependencies.getBrowserSession(c.req.raw.headers);
    if (!actorSession) {
      return authError(c, 401, "UNAUTHORIZED", "Authentication required");
    }
    if (!isAdminEmail(actorSession.user.email)) {
      return authError(c, 403, "FORBIDDEN", "Admin access required");
    }

    const targetUser = await dependencies.findUserById(parsedBody.data.userId);
    if (!targetUser) {
      return authError(c, 404, "IMPERSONATION_TARGET_NOT_FOUND", "The target user was not found");
    }
    if (targetUser.id === actorSession.user.id) {
      return authError(c, 403, "IMPERSONATION_SELF_TARGET", "You cannot impersonate yourself");
    }
    if (isAdminEmail(targetUser.email)) {
      return authError(
        c,
        403,
        "IMPERSONATION_ADMIN_TARGET",
        "You cannot impersonate another administrator",
      );
    }

    await next();
    if (c.res.status < 400) {
      dependencies.logLifecycle(
        {
          event: "admin_impersonation_started",
          actorUserId: actorSession.user.id,
          targetUserId: targetUser.id,
          ...getLifecycleContext(c.req.raw.headers),
        },
        "admin impersonation started",
      );
    }
  };
}
