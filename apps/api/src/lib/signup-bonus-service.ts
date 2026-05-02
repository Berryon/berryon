import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { and, count, eq, gte, inArray, sql } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie } from "hono/cookie";
import { db } from "../db";
import { creditRecords, rewardEvents } from "../db/schema";
import { type CreditExecutor, addPermanentCredits } from "./credits-service";
import { getClientIp } from "./rate-limit";
import { SIGNUP_REWARD_EVENT_COOKIE, hashRewardIdentifier } from "./reward-event-service";

const DAILY_SIGNUP_BONUS_IP_LIMIT = 3;
const WEEKLY_SIGNUP_BONUS_IP_LIMIT = 10;
const ROLLING_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getCurrentUtcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function hasSignupBonusCreditRecord(
  executor: CreditExecutor,
  userId: string,
): Promise<boolean> {
  const [record] = await executor
    .select({ value: count() })
    .from(creditRecords)
    .where(and(eq(creditRecords.userId, userId), eq(creditRecords.type, "signup_bonus")));

  return (record?.value ?? 0) > 0;
}

async function hasEvaluatedSignupBonusEvent(
  executor: CreditExecutor,
  userId: string,
): Promise<boolean> {
  const [event] = await executor
    .select({ value: count() })
    .from(rewardEvents)
    .where(
      and(
        eq(rewardEvents.userId, userId),
        eq(rewardEvents.type, "signup_bonus"),
        inArray(rewardEvents.status, ["granted", "blocked"]),
      ),
    );

  return (event?.value ?? 0) > 0;
}

async function lockUserForSignupBonusEvaluation(
  executor: CreditExecutor,
  userId: string,
): Promise<void> {
  await executor.execute(sql`
    SELECT id
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `);
}

async function lockSignupBonusIpCaps(executor: CreditExecutor, ipHash: string): Promise<void> {
  const lockKey = `signup_bonus_ip:${ipHash}`;
  await executor.execute(sql`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `);
}

async function findPendingSignupRewardEvent(input: {
  executor: CreditExecutor;
  cookieEventId?: string;
  emailHash: string;
}) {
  if (input.cookieEventId) {
    const [event] = await input.executor
      .update(rewardEvents)
      .set({ status: "processing", updatedAt: new Date() })
      .where(
        and(
          eq(rewardEvents.id, input.cookieEventId),
          eq(rewardEvents.type, "signup_bonus"),
          eq(rewardEvents.status, "pending"),
        ),
      )
      .returning();

    if (event) {
      return { event, matchedCookie: true };
    }
  }

  const [event] = await input.executor
    .update(rewardEvents)
    .set({ status: "processing", updatedAt: new Date() })
    .where(
      and(
        eq(rewardEvents.type, "signup_bonus"),
        eq(rewardEvents.status, "pending"),
        eq(rewardEvents.emailHash, input.emailHash),
        eq(
          rewardEvents.id,
          sql`(
            SELECT id
            FROM reward_events
            WHERE type = 'signup_bonus'
              AND status = 'pending'
              AND email_hash = ${input.emailHash}
            ORDER BY created_at DESC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )`,
        ),
      ),
    )
    .returning();

  return { event, matchedCookie: false };
}

async function countGrantedSignupBonusesForIp(
  executor: CreditExecutor,
  ipHash: string,
  since: Date,
): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(rewardEvents)
    .where(
      and(
        eq(rewardEvents.type, "signup_bonus"),
        eq(rewardEvents.status, "granted"),
        eq(rewardEvents.ipHash, ipHash),
        gte(rewardEvents.qualifiedAt, since),
      ),
    );

  return row?.value ?? 0;
}

async function blockSignupRewardEvent(input: {
  executor: CreditExecutor;
  eventId: string;
  userId: string;
  ipHash: string;
  reason: string;
}) {
  await input.executor
    .update(rewardEvents)
    .set({
      status: "blocked",
      reason: input.reason,
      userId: input.userId,
      ipHash: input.ipHash,
      updatedAt: new Date(),
    })
    .where(eq(rewardEvents.id, input.eventId));
}

/**
 * Grants the promised permanent signup bonus at the actual user-creation boundary.
 *
 * The prepare/evaluate reward-event flow still records Turnstile/IP context when
 * available, but it must not be the only path to the product promise: every new
 * user should receive the permanent signup bonus exactly once.
 */
export async function grantSignupBonusForNewUser(userId: string, email: string): Promise<void> {
  try {
    const emailHash = hashRewardIdentifier(normalizeEmail(email));

    await db.transaction(async (tx) => {
      await lockUserForSignupBonusEvaluation(tx, userId);
      if (await hasSignupBonusCreditRecord(tx, userId)) return;

      const { event } = await findPendingSignupRewardEvent({
        executor: tx,
        emailHash,
      });

      const metadata: Record<string, unknown> = { source: "user_create" };
      if (event) {
        metadata.rewardEventId = event.id;
        if (event.ipHash) {
          metadata.ipHash = event.ipHash;
        }
      }

      await addPermanentCredits(userId, SIGNUP_BONUS_CREDITS, "signup_bonus", metadata, tx);

      if (event) {
        const grantTime = new Date();
        await tx
          .update(rewardEvents)
          .set({
            status: "granted",
            userId,
            amount: SIGNUP_BONUS_CREDITS,
            qualifiedAt: grantTime,
            updatedAt: grantTime,
          })
          .where(eq(rewardEvents.id, event.id));
      }
    });
  } catch (error) {
    console.error(`Failed to grant signup bonus for new user ${userId}:`, error);
  }
}

/**
 * Evaluates a prepared signup bonus reward for the current request.
 *
 * This is intentionally fail-closed and non-throwing for auth/user flows:
 * users should still be able to create accounts and sign in even if reward
 * evaluation cannot grant credits.
 */
export async function ensureSignupBonusEvaluated(
  c: Context,
  userId: string,
  email: string,
): Promise<void> {
  try {
    const cookieEventId = getCookie(c, SIGNUP_REWARD_EVENT_COOKIE);
    const emailHash = hashRewardIdentifier(normalizeEmail(email));
    const ip = getClientIp(c.req.raw.headers);
    const ipHash = hashRewardIdentifier(ip);

    await db.transaction(async (tx) => {
      if (
        (await hasSignupBonusCreditRecord(tx, userId)) ||
        (await hasEvaluatedSignupBonusEvent(tx, userId))
      ) {
        return;
      }

      const { event } = await findPendingSignupRewardEvent({
        executor: tx,
        cookieEventId,
        emailHash,
      });

      if (!event) {
        return;
      }

      await lockSignupBonusIpCaps(tx, ipHash);

      const now = new Date();
      const todayStart = getCurrentUtcDayStart(now);
      const weekStart = new Date(now.getTime() - ROLLING_WEEK_MS);
      const dailyGrantCount = await countGrantedSignupBonusesForIp(tx, ipHash, todayStart);
      if (dailyGrantCount >= DAILY_SIGNUP_BONUS_IP_LIMIT) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash,
          reason: "ip_daily_limit",
        });
        return;
      }

      const weeklyGrantCount = await countGrantedSignupBonusesForIp(tx, ipHash, weekStart);
      if (weeklyGrantCount >= WEEKLY_SIGNUP_BONUS_IP_LIMIT) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash,
          reason: "ip_weekly_limit",
        });
        return;
      }

      await lockUserForSignupBonusEvaluation(tx, userId);
      if (
        (await hasSignupBonusCreditRecord(tx, userId)) ||
        (await hasEvaluatedSignupBonusEvent(tx, userId))
      ) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash,
          reason: "signup_bonus_already_granted",
        });
        return;
      }

      const grantTime = new Date();

      await addPermanentCredits(
        userId,
        SIGNUP_BONUS_CREDITS,
        "signup_bonus",
        { rewardEventId: event.id, ipHash },
        tx,
      );

      await tx
        .update(rewardEvents)
        .set({
          status: "granted",
          userId,
          amount: SIGNUP_BONUS_CREDITS,
          ipHash,
          qualifiedAt: grantTime,
          updatedAt: grantTime,
        })
        .where(eq(rewardEvents.id, event.id));
    });
  } catch (error) {
    console.error(`Failed to evaluate signup bonus for ${userId}:`, error);
  } finally {
    deleteCookie(c, SIGNUP_REWARD_EVENT_COOKIE, { path: "/" });
  }
}
