import { eq } from "drizzle-orm";
import type { Context, MiddlewareHandler } from "hono";
import { z } from "zod";
import { auth } from "../auth";
import { authAdminUserIds } from "../auth-admin-ids";
import { db } from "../db";
import { user } from "../db/schema";
import { appLogger } from "../lib/logger";
import { identifyRequest } from "../lib/request-context";
import { recordSecurityEvent } from "../lib/security-audit";
import { isVerifiedAdmin } from "./admin";

const IMPERSONATE_PATH = "/api/auth/admin/impersonate-user";
const STOP_PATH = "/api/auth/admin/stop-impersonating";
const BAN_PATH = "/api/auth/admin/ban-user";
const UNBAN_PATH = "/api/auth/admin/unban-user";
const TARGET_ACTION_PATHS = new Set([IMPERSONATE_PATH, BAN_PATH, UNBAN_PATH]);

const targetActionBodySchema = z.object({
  userId: z.string().min(1),
  banReason: z.unknown().optional(),
});

export type AuthAdminBrowserSession = {
  user: { id: string; email: string; emailVerified: boolean };
  session: { id: string; impersonatedBy?: string | null };
};

export type AuthAdminDependencies = {
  getBrowserSession(headers: Headers): Promise<AuthAdminBrowserSession | null>;
  findUserById(
    userId: string,
  ): Promise<{ id: string; email: string; emailVerified: boolean; role: string | null } | null>;
  logLifecycle(data: Record<string, unknown>, message: string): void;
};

function authError(c: Context, status: 400 | 401 | 403 | 404, code: string, message: string) {
  return c.json({ code, message }, status);
}

function getRequestIp(headers: Headers): string | undefined {
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip") ||
    undefined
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
      .select({
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
        role: user.role,
      })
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
    if (c.req.method !== "POST" || (path !== STOP_PATH && !TARGET_ACTION_PATHS.has(path))) {
      return c.notFound();
    }

    if (path === STOP_PATH) {
      const currentSession = await dependencies.getBrowserSession(c.req.raw.headers);
      await next();

      const actorUserId = currentSession?.session.impersonatedBy;
      if (c.res.status < 400 && actorUserId) {
        identifyRequest(currentSession.user.id, currentSession.session.id);
        await recordSecurityEvent({
          event: "admin_impersonation_stopped",
          outcome: "allowed",
          userId: currentSession.user.id,
          actorUserId,
          httpStatus: c.res.status,
        });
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

    const parsedBody = targetActionBodySchema.safeParse(body);
    if (!parsedBody.success) {
      return authError(c, 400, "BAD_REQUEST", "A target user is required");
    }

    const actorSession = await dependencies.getBrowserSession(c.req.raw.headers);
    if (!actorSession) {
      return authError(c, 401, "UNAUTHORIZED", "Authentication required");
    }
    identifyRequest(actorSession.user.id, actorSession.session.id);
    if (!isVerifiedAdmin(actorSession.user)) {
      return authError(c, 403, "FORBIDDEN", "Admin access required");
    }

    const targetUser = await dependencies.findUserById(parsedBody.data.userId);
    if (!targetUser) {
      const code =
        path === IMPERSONATE_PATH ? "IMPERSONATION_TARGET_NOT_FOUND" : "ADMIN_TARGET_NOT_FOUND";
      return authError(c, 404, code, "The target user was not found");
    }
    if (targetUser.id === actorSession.user.id) {
      const code = path === IMPERSONATE_PATH ? "IMPERSONATION_SELF_TARGET" : "ADMIN_SELF_TARGET";
      return authError(c, 403, code, "You cannot target your own administrator account");
    }
    if (
      isVerifiedAdmin(targetUser) ||
      targetUser.role?.split(",").some((role) => role.trim() === "admin") ||
      authAdminUserIds.includes(targetUser.id)
    ) {
      const code =
        path === IMPERSONATE_PATH ? "IMPERSONATION_ADMIN_TARGET" : "ADMIN_TARGET_PROTECTED";
      return authError(c, 403, code, "You cannot target another administrator");
    }

    await next();
    if (c.res.status < 400) {
      let event = "admin_user_unbanned";
      let message = "admin user unbanned";
      if (path === IMPERSONATE_PATH) {
        event = "admin_impersonation_started";
        message = "admin impersonation started";
      } else if (path === BAN_PATH) {
        event = "admin_user_banned";
        message = "admin user banned";
      }

      await recordSecurityEvent({
        event,
        outcome: "allowed",
        userId: targetUser.id,
        actorUserId: actorSession.user.id,
        httpStatus: c.res.status,
      });
      dependencies.logLifecycle(
        {
          event,
          actorUserId: actorSession.user.id,
          targetUserId: targetUser.id,
          ...getLifecycleContext(c.req.raw.headers),
          ...(path === BAN_PATH && typeof parsedBody.data.banReason === "string"
            ? { banReason: parsedBody.data.banReason }
            : {}),
        },
        message,
      );
    }
  };
}
