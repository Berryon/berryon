import { zValidator } from "@hono/zod-validator";
import {
  DAILY_GRANT_CREDITS,
  getEffectivePlanTier,
  getPlanEntitlements,
  paginationSchema,
  updateUserSchema,
  updateUserTimezoneSchema,
} from "@repo/shared";
import { and, count, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { db } from "../db";
import { creditRecords, projects, user } from "../db/schema";
import { env } from "../env";
import {
  getSubscriptionNextRefreshDate,
  needsDailyAllowanceRefresh,
  needsSubscriptionAllowanceRefresh,
} from "../lib/credit-allowance-service";
import { DEFAULT_HIDDEN_CREDIT_RECORD_TYPES } from "../lib/credit-history-filter";
import { ensureAllCreditAllowances } from "../lib/credits-service";
import { getSessionOrMock } from "../lib/mock-session";
import {
  getClearLegacyReferralAttributionCookieOptions,
  getClearReferralAttributionCookieOptions,
  REFERRAL_ATTRIBUTION_COOKIE,
  readReferralAttributionCookie,
} from "../lib/referral-attribution";
import { applyReferral, grantQualifiedReferralRewardsForUser } from "../lib/referral-service";
import { errors, ok } from "../lib/response";
import { invalidateSessionCacheForUser } from "../lib/session-cache";
import {
  ensureSignupBonusEvaluated,
  hasSignupRewardEventCookie,
} from "../lib/signup-bonus-service";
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
      credits: true,
      dailyBalance: true,
      subscriptionBalance: true,
      permanentBalance: true,
      timezone: true,
      dailyGrantedAt: true,
      subscriptionGrantedAt: true,
      planTier: true,
      subscriptionStatus: true,
      subscriptionBillingInterval: true,
      subscriptionCurrentPeriodStart: true,
      subscriptionCurrentPeriodEnd: true,
      subscriptionCancelAtPeriodEnd: true,
      signupBonusEvaluatedAt: true,
    },
    extras: {
      hasPurchasedCredits: sql<boolean>`(${user.hasPurchasedCredits} OR EXISTS (
        SELECT 1 FROM "orders"
        WHERE "orders"."user_id" = ${userId}
          AND "orders"."status" = 'completed'
          AND "orders"."amount" > 0
      ))`.as("has_purchased_credits_computed"),
      hasPendingReferral: sql<boolean>`EXISTS (
        SELECT 1 FROM "referrals"
        WHERE "referrals"."referred_id" = ${userId}
          AND "referrals"."referrer_reward_status" = 'pending'
      )`.as("has_pending_referral"),
    },
  });
  return row ?? null;
}

const userRoute = new Hono()
  /**
   * GET /user/me
   * Get current user's profile including credits.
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
    if (snapshot.signupBonusEvaluatedAt === null || hasSignupCookie) {
      await ensureSignupBonusEvaluated(c, session.user.id, session.user.email);
      mutated = true;
    }

    if (readReferralAttributionCookie(c.req.raw.headers)) {
      await applySignupReferralAttribution(c, session.user.id);
      mutated = true;
    }

    const allowanceRow = {
      daily_balance: snapshot.dailyBalance,
      daily_granted_at: snapshot.dailyGrantedAt,
      subscription_balance: snapshot.subscriptionBalance,
      subscription_granted_at: snapshot.subscriptionGrantedAt,
      timezone: snapshot.timezone,
      plan_tier: snapshot.planTier,
      subscription_status: snapshot.subscriptionStatus,
      subscription_billing_interval: snapshot.subscriptionBillingInterval,
      subscription_current_period_start: snapshot.subscriptionCurrentPeriodStart,
      subscription_current_period_end: snapshot.subscriptionCurrentPeriodEnd,
    };

    if (
      needsDailyAllowanceRefresh(allowanceRow) ||
      needsSubscriptionAllowanceRefresh(allowanceRow)
    ) {
      await db.transaction((tx) => ensureAllCreditAllowances(tx, session.user.id));
      mutated = true;
    }

    if (snapshot.hasPendingReferral) {
      await grantQualifiedReferralRewardsForUser(session.user.id);
      mutated = true;
    }

    if (mutated) {
      snapshot = await fetchUserProfileSnapshot(session.user.id);
      if (!snapshot) {
        return errors.notFound(c, "User not found");
      }
    }

    const {
      dailyGrantedAt: _dailyGrantedAt,
      subscriptionGrantedAt: _subscriptionGrantedAt,
      signupBonusEvaluatedAt: _signupBonusEvaluatedAt,
      hasPendingReferral: _hasPendingReferral,
      hasPurchasedCredits,
      ...userData
    } = snapshot;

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

    return ok(c, {
      ...userData,
      hasPurchasedCredits: Boolean(hasPurchasedCredits) || env.SELF_HOST_MODE,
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
