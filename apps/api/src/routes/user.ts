import { zValidator } from "@hono/zod-validator";
import {
  DAILY_GRANT_CREDITS,
  getEffectivePlanTier,
  getPlanEntitlements,
  paginationSchema,
  updateUserSchema,
  updateUserTimezoneSchema,
} from "@repo/shared";
import { and, count, desc, eq, gt, inArray, notInArray } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { db } from "../db";
import { creditRecords, orders, projects, user } from "../db/schema";
import { getSubscriptionNextRefreshDate } from "../lib/credit-allowance-service";
import { DEFAULT_HIDDEN_CREDIT_RECORD_TYPES } from "../lib/credit-history-filter";
import { ensureDailyGranted, ensureSubscriptionAllowance } from "../lib/credits-service";
import { getSessionOrMock } from "../lib/mock-session";
import {
  getClearLegacyReferralAttributionCookieOptions,
  getClearReferralAttributionCookieOptions,
  REFERRAL_ATTRIBUTION_COOKIE,
  readReferralAttributionCookie,
} from "../lib/referral-attribution";
import { applyReferral, grantQualifiedReferralRewardsForUser } from "../lib/referral-service";
import { errors, ok } from "../lib/response";
import { ensureSignupBonusEvaluated } from "../lib/signup-bonus-service";
import { isAdminEmail } from "../middleware/admin";

async function applySignupReferralAttribution(c: Context, userId: string) {
  const referralCode = readReferralAttributionCookie(c.req.raw.headers);
  if (!referralCode) return;

  try {
    await applyReferral(userId, referralCode);
  } catch (error) {
    console.error(`Failed to apply referral attribution for ${userId}:`, error);
  } finally {
    deleteCookie(c, REFERRAL_ATTRIBUTION_COOKIE, getClearReferralAttributionCookieOptions());
    deleteCookie(c, REFERRAL_ATTRIBUTION_COOKIE, getClearLegacyReferralAttributionCookieOptions());
  }
}

/**
 * Delete a user and all associated data.
 * Cascade rules in schema handle sessions, accounts, projects, orders, etc.
 */
export async function deleteUser(userId: string): Promise<void> {
  const deleted = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id });
  if (deleted.length === 0) {
    throw new Error("User not found");
  }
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

const userRoute = new Hono()
  /**
   * GET /user/me
   * Get current user's profile including credits
   */
  .get("/me", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    await ensureSignupBonusEvaluated(c, session.user.id, session.user.email);
    await applySignupReferralAttribution(c, session.user.id);

    // Lazy temporary-credit refresh, wrapped in its own tx.
    await db.transaction(async (tx) => {
      await ensureDailyGranted(tx, session.user.id);
      await ensureSubscriptionAllowance(tx, session.user.id);
    });
    await grantQualifiedReferralRewardsForUser(session.user.id);

    const userData = await db.query.user.findFirst({
      where: eq(user.id, session.user.id),
      columns: {
        id: true,
        name: true,
        email: true,
        handle: true,
        bio: true,
        website: true,
        credits: true,
        dailyBalance: true,
        subscriptionBalance: true,
        permanentBalance: true,
        timezone: true,
        planTier: true,
        subscriptionStatus: true,
        subscriptionBillingInterval: true,
        subscriptionCurrentPeriodStart: true,
        subscriptionCurrentPeriodEnd: true,
        subscriptionCancelAtPeriodEnd: true,
      },
    });

    if (!userData) {
      return errors.notFound(c, "User not found");
    }

    const effectiveTier = getEffectivePlanTier({
      tier: userData.planTier,
      status: userData.subscriptionStatus,
    });
    const subscriptionNextRefreshAt =
      effectiveTier === "free"
        ? null
        : getSubscriptionNextRefreshDate({
            timezone: userData.timezone,
            subscription_billing_interval: userData.subscriptionBillingInterval,
            subscription_current_period_start: userData.subscriptionCurrentPeriodStart,
            subscription_current_period_end: userData.subscriptionCurrentPeriodEnd,
          });

    const purchasedCredits = await db.query.orders.findFirst({
      where: and(
        eq(orders.userId, session.user.id),
        eq(orders.status, "completed"),
        gt(orders.amount, 0),
      ),
      columns: { id: true },
    });

    return ok(c, {
      ...userData,
      hasPurchasedCredits: !!purchasedCredits,
      isAdmin: isAdminEmail(session.user.email),
      dailyGrantAmount: DAILY_GRANT_CREDITS,
      plan: {
        tier: userData.planTier,
        effectiveTier,
        subscriptionStatus: userData.subscriptionStatus,
        billingInterval: userData.subscriptionBillingInterval,
        currentPeriodEnd: userData.subscriptionCurrentPeriodEnd,
        nextRefreshAt: subscriptionNextRefreshAt,
        cancelAtPeriodEnd: userData.subscriptionCancelAtPeriodEnd,
      },
      entitlements: getPlanEntitlements(effectiveTier),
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
        credits: user.credits,
        dailyBalance: user.dailyBalance,
        subscriptionBalance: user.subscriptionBalance,
        permanentBalance: user.permanentBalance,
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
   * GET /user/credits/history
   * Get paginated credit change history for current user
   */
  .get("/credits/history", zValidator("query", paginationSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { page, limit } = c.req.valid("query");
    const offset = (page - 1) * limit;
    const visibleCreditRecords = and(
      eq(creditRecords.userId, session.user.id),
      notInArray(creditRecords.type, [...DEFAULT_HIDDEN_CREDIT_RECORD_TYPES]),
    );

    const [records, countResult] = await Promise.all([
      db.query.creditRecords.findMany({
        where: visibleCreditRecords,
        orderBy: [desc(creditRecords.createdAt)],
        limit,
        offset,
      }),
      db.select({ total: count() }).from(creditRecords).where(visibleCreditRecords),
    ]);

    // Resolve project names from metadata.projectId
    const projectIds = [
      ...new Set(
        records
          .map((r) => (r.metadata as Record<string, unknown> | null)?.projectId)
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

    const recordsWithProject = records.map((r) => {
      const meta = r.metadata as Record<string, unknown> | null;
      const projectId = typeof meta?.projectId === "string" ? meta.projectId : null;
      return {
        ...r,
        projectName: projectId ? (projectMap.get(projectId) ?? null) : null,
      };
    });

    return ok(c, {
      records: recordsWithProject,
      pagination: {
        page,
        limit,
        total: countResult[0]?.total ?? 0,
      },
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
