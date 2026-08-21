import { SIGNUP_BONUS_CREDITS } from "@repo/shared";
import { and, count, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie } from "hono/cookie";
import { db } from "../db";
import { creditRecords, rewardEvents, user } from "../db/schema";
import { env } from "../env";
import { type CreditExecutor, addPermanentCredits } from "./credits-service";
import {
  canonicalizeEmailForReward,
  getEmailDomain,
  getRegistrationEmailBlockReason,
} from "./email-risk";
import { getClientIp } from "./rate-limit";
import { SIGNUP_REWARD_EVENT_COOKIE, hashRewardIdentifier } from "./reward-event-service";

const DAILY_SIGNUP_BONUS_IP_LIMIT = 3;
const WEEKLY_SIGNUP_BONUS_IP_LIMIT = 10;
const ROLLING_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEW_ACCOUNT_REWARD_EVALUATION_WINDOW_MS = 60 * 60 * 1000;
const SIGNUP_BONUS_COOLDOWN_MS = env.NODE_ENV === "production" ? 24 * 60 * 60 * 1000 : 0;

export function isSignupBonusCooldownActive(
  createdAt: Date,
  now = new Date(),
  cooldownMs = SIGNUP_BONUS_COOLDOWN_MS,
): boolean {
  return cooldownMs > 0 && now.getTime() - createdAt.getTime() < cooldownMs;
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
): Promise<Date> {
  const result = await executor.execute(sql`
    SELECT id, created_at
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `);
  const [row] = result as unknown as Array<{ created_at: Date | string }>;
  if (!row) throw new Error("User not found");
  return row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
}

async function lockSignupBonusIpCaps(executor: CreditExecutor, ipHash: string): Promise<void> {
  const lockKey = `signup_bonus_ip:${ipHash}`;
  await executor.execute(sql`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `);
}

async function lockSignupBonusEmailIdentity(
  executor: CreditExecutor,
  emailHash: string,
): Promise<void> {
  const lockKey = `signup_bonus_email:${emailHash}`;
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
          or(eq(rewardEvents.emailHash, input.emailHash), isNull(rewardEvents.emailHash)),
        ),
      )
      .returning();

    if (event) {
      return event;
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

  return event;
}

async function findGrantedSignupBonusForEmail(
  executor: CreditExecutor,
  emailHash: string,
): Promise<{ userId: string | null } | null> {
  const [event] = await executor
    .select({ userId: rewardEvents.userId })
    .from(rewardEvents)
    .where(
      and(
        eq(rewardEvents.type, "signup_bonus"),
        eq(rewardEvents.status, "granted"),
        eq(rewardEvents.emailHash, emailHash),
      ),
    )
    .limit(1);

  return event ?? null;
}

async function findHistoricalSignupBonusForEmail(
  executor: CreditExecutor,
  canonicalEmail: string,
): Promise<{ userId: string } | null> {
  const domain = getEmailDomain(canonicalEmail);
  if (!domain) return null;

  const domains = domain === "gmail.com" ? ["gmail.com", "googlemail.com"] : [domain];
  const rows = await executor
    .select({ userId: user.id, email: user.email })
    .from(creditRecords)
    .innerJoin(user, eq(user.id, creditRecords.userId))
    .where(
      and(
        eq(creditRecords.type, "signup_bonus"),
        inArray(sql<string>`lower(split_part(${user.email}, '@', 2))`, domains),
      ),
    );

  return rows.find((row) => canonicalizeEmailForReward(row.email) === canonicalEmail) ?? null;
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

async function blockMissingSignupVerification(input: {
  executor: CreditExecutor;
  userId: string;
  emailHash: string;
  ipHash: string;
  userCreatedAt: Date;
}) {
  if (Date.now() - input.userCreatedAt.getTime() > NEW_ACCOUNT_REWARD_EVALUATION_WINDOW_MS) {
    return;
  }

  await input.executor.insert(rewardEvents).values({
    type: "signup_bonus",
    status: "blocked",
    amount: 0,
    userId: input.userId,
    emailHash: input.emailHash,
    ipHash: input.ipHash,
    reason: "missing_signup_verification",
    updatedAt: new Date(),
  });
}

/**
 * Evaluates a prepared signup bonus reward for the current request.
 *
 * This is intentionally fail-closed and non-throwing for authenticated user
 * flows: reward evaluation must not break an otherwise valid session.
 */
export async function ensureSignupBonusEvaluated(
  c: Context,
  userId: string,
  email: string,
): Promise<void> {
  try {
    const cookieEventId = getCookie(c, SIGNUP_REWARD_EVENT_COOKIE);
    const emailHash = hashRewardIdentifier(canonicalizeEmailForReward(email));
    const ip = getClientIp(c.req.raw.headers);
    const requestIpHash = hashRewardIdentifier(ip);

    await db.transaction(async (tx) => {
      const userCreatedAt = await lockUserForSignupBonusEvaluation(tx, userId);
      const alreadyEvaluated =
        (await hasSignupBonusCreditRecord(tx, userId)) ||
        (await hasEvaluatedSignupBonusEvent(tx, userId));

      const event = await findPendingSignupRewardEvent({
        executor: tx,
        cookieEventId,
        emailHash,
      });

      if (alreadyEvaluated) {
        if (event) {
          await blockSignupRewardEvent({
            executor: tx,
            eventId: event.id,
            userId,
            ipHash: event.ipHash ?? requestIpHash,
            reason: "signup_bonus_already_evaluated",
          });
        }
        return;
      }

      if (!event) {
        await blockMissingSignupVerification({
          executor: tx,
          userId,
          emailHash,
          ipHash: requestIpHash,
          userCreatedAt,
        });
        return;
      }

      if (isSignupBonusCooldownActive(event.createdAt)) {
        await tx
          .update(rewardEvents)
          .set({ status: "pending", updatedAt: new Date() })
          .where(eq(rewardEvents.id, event.id));
        return;
      }

      const eventIpHash = event.ipHash ?? requestIpHash;
      await lockSignupBonusEmailIdentity(tx, emailHash);
      await lockSignupBonusIpCaps(tx, eventIpHash);

      const emailBlockReason = event.reason ?? getRegistrationEmailBlockReason(email);
      if (emailBlockReason) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash: eventIpHash,
          reason: emailBlockReason,
        });
        return;
      }

      const priorEmailGrant = await findGrantedSignupBonusForEmail(tx, emailHash);
      const historicalEmailGrant = await findHistoricalSignupBonusForEmail(
        tx,
        canonicalizeEmailForReward(email),
      );
      if (
        (priorEmailGrant && priorEmailGrant.userId !== userId) ||
        (historicalEmailGrant && historicalEmailGrant.userId !== userId)
      ) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash: eventIpHash,
          reason: "canonical_email_already_rewarded",
        });
        return;
      }

      const now = new Date();
      const todayStart = getCurrentUtcDayStart(now);
      const weekStart = new Date(now.getTime() - ROLLING_WEEK_MS);
      const dailyGrantCount = await countGrantedSignupBonusesForIp(tx, eventIpHash, todayStart);
      if (dailyGrantCount >= DAILY_SIGNUP_BONUS_IP_LIMIT) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash: eventIpHash,
          reason: "ip_daily_limit",
        });
        return;
      }

      const weeklyGrantCount = await countGrantedSignupBonusesForIp(tx, eventIpHash, weekStart);
      if (weeklyGrantCount >= WEEKLY_SIGNUP_BONUS_IP_LIMIT) {
        await blockSignupRewardEvent({
          executor: tx,
          eventId: event.id,
          userId,
          ipHash: eventIpHash,
          reason: "ip_weekly_limit",
        });
        return;
      }

      const grantTime = new Date();

      await addPermanentCredits(
        userId,
        SIGNUP_BONUS_CREDITS,
        "signup_bonus",
        { rewardEventId: event.id, ipHash: eventIpHash },
        tx,
      );

      await tx
        .update(rewardEvents)
        .set({
          status: "granted",
          userId,
          amount: SIGNUP_BONUS_CREDITS,
          emailHash,
          ipHash: eventIpHash,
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
