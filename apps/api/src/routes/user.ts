import { zValidator } from "@hono/zod-validator";
import {
  BERRYON_ACCOUNT_LIMITS,
  paginationSchema,
  updateUserSchema,
  updateUserTimezoneSchema,
} from "@repo/shared";
import { eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { projects, user } from "../db/schema";
import { env } from "../env";
import { getBalanceHistory } from "../lib/balance-history";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { isSelfHostMode } from "../lib/self-host-mode";
import { invalidateSessionCacheForUser } from "../lib/session-cache";
import {
  ensureSignupBonusEvaluated,
  hasSignupRewardEventCookie,
} from "../lib/signup-bonus-service";
import { isAdminEmail } from "../middleware/admin";

/**
 * Delete a user and all associated data.
 * Cascade rules in schema handle sessions, accounts, projects, orders, etc.
 */
export async function deleteUser(userId: string): Promise<void> {
  const deleted = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id });
  if (deleted.length === 0) {
    throw new Error("User not found");
  }
  invalidateSessionCacheForUser(userId);
}

/**
 * Update a user's IANA timezone.
 * Returns the updated id + timezone, or throws if user not found or timezone is invalid.
 */
export async function updateUserTimezone(
  userId: string,
  timezone: string,
): Promise<{ id: string; timezone: string }> {
  const { isValidTimezone } = await import("../lib/local-date");
  if (!isValidTimezone(timezone)) {
    throw new Error("INVALID_TIMEZONE");
  }

  const [updated] = await db
    .update(user)
    .set({ timezone, updatedAt: new Date() })
    .where(eq(user.id, userId))
    .returning({ id: user.id, timezone: user.timezone });

  if (!updated) {
    throw new Error("User not found");
  }

  return updated;
}

async function fetchUserProfileSnapshot(userId: string) {
  const row = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: {
      id: true,
      name: true,
      email: true,
      handle: true,
      bio: true,
      website: true,
      balanceMicroUsd: true,
      timezone: true,
      signupBonusEvaluatedAt: true,
    },
    extras: {
      hasPurchased: sql<boolean>`(${user.hasPurchased} OR EXISTS (
        SELECT 1 FROM "orders"
        WHERE "orders"."user_id" = ${userId}
          AND "orders"."status" = 'completed'
          AND "orders"."amount" > 0
      ))`.as("has_purchased_computed"),
    },
  });
  return row ?? null;
}

const userRoute = new Hono()
  /**
   * GET /user/me
   * Get current user's profile including the balance in micro-USD.
   * Steady-state fast path: 1 indexed SELECT, 0 write transactions, 0 row locks.
   */
  .get("/me", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    let snapshot = await fetchUserProfileSnapshot(session.user.id);
    if (!snapshot) {
      return errors.notFound(c, "User not found");
    }

    let mutated = false;
    const hasSignupCookie = hasSignupRewardEventCookie(c);
    if (!isSelfHostMode() && (snapshot.signupBonusEvaluatedAt === null || hasSignupCookie)) {
      await ensureSignupBonusEvaluated(c, session.user.id, session.user.email);
      mutated = true;
    }

    if (mutated) {
      snapshot = await fetchUserProfileSnapshot(session.user.id);
      if (!snapshot) {
        return errors.notFound(c, "User not found");
      }
    }

    const { signupBonusEvaluatedAt: _signupBonusEvaluatedAt, hasPurchased, ...userData } = snapshot;

    return ok(c, {
      ...userData,
      hasPurchased: Boolean(hasPurchased) || env.SELF_HOST_MODE,
      /** Self-host mode has no balance; the UI shows estimated costs only. */
      billingEnabled: !isSelfHostMode(),
      isAdmin: isAdminEmail(session.user.email),
      limits: BERRYON_ACCOUNT_LIMITS,
    });
  })

  /**
   * PATCH /user/me
   * Update current user's profile
   */
  .patch("/me", zValidator("json", updateUserSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { name } = c.req.valid("json");

    const [updatedUser] = await db
      .update(user)
      .set({ name, updatedAt: new Date() })
      .where(eq(user.id, session.user.id))
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        handle: user.handle,
        bio: user.bio,
        website: user.website,
        balanceMicroUsd: user.balanceMicroUsd,
        timezone: user.timezone,
      });

    if (!updatedUser) {
      return errors.notFound(c, "User not found");
    }

    return ok(c, updatedUser);
  })

  /**
   * POST /user/timezone
   * Update current user's IANA timezone
   */
  .post("/timezone", zValidator("json", updateUserTimezoneSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { timezone } = c.req.valid("json");

    try {
      const updated = await updateUserTimezone(session.user.id, timezone);
      return ok(c, updated);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "INVALID_TIMEZONE") {
          return errors.badRequest(c, "Invalid IANA timezone");
        }
        if (error.message === "User not found") {
          return errors.notFound(c, "User not found");
        }
      }
      throw error;
    }
  })

  /**
   * GET /user/balance/history
   * Paginated balance history, newest first. Includes read-only entries from
   * the legacy credit ledger, converted at $0.01 per credit.
   */
  .get("/balance/history", zValidator("query", paginationSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("query");
    const { entries, total } = await getBalanceHistory(session.user.id, page, limit);

    // Resolve project names from metadata.projectId
    const projectIds = [
      ...new Set(
        entries
          .map((entry) => entry.metadata?.projectId)
          .filter((id): id is string => typeof id === "string"),
      ),
    ];

    const projectMap = new Map<string, string>();
    if (projectIds.length > 0) {
      const projectRows = await db
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(inArray(projects.id, projectIds));
      for (const p of projectRows) {
        projectMap.set(p.id, p.name);
      }
    }

    const entriesWithProject = entries.map((entry) => {
      const projectId = entry.metadata?.projectId;
      return {
        ...entry,
        projectName: typeof projectId === "string" ? (projectMap.get(projectId) ?? null) : null,
      };
    });

    return ok(c, {
      entries: entriesWithProject,
      pagination: { page, limit, total },
    });
  })

  /**
   * DELETE /user/me
   * Delete current user's account and all associated data
   */
  .delete("/me", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    try {
      await deleteUser(session.user.id);
      return ok(c, { deleted: true });
    } catch (error) {
      if (error instanceof Error && error.message === "User not found") {
        return errors.notFound(c, "User not found");
      }
      throw error;
    }
  });

export default userRoute;
