import { SIGNUP_BONUS_MICRO_USD } from "@repo/shared";
import { and, count, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, getCookie } from "hono/cookie";
import { db } from "../db";
import { balanceLedger, creditRecords, rewardEvents, user } from "../db/schema";
import { addBalance, type BalanceExecutor } from "./balance-service";
import {
  canonicalizeEmailForReward,
  getEmailDomain,
  getRegistrationEmailBlockReason,
} from "./email-risk";
import { getClientIp } from "./rate-limit";
import { hashRewardIdentifier, SIGNUP_REWARD_EVENT_COOKIE } from "./reward-event-service";

const DAILY_SIGNUP_BONUS_IP_LIMIT = 3;
const WEEKLY_SIGNUP_BONUS_IP_LIMIT = 10;
const ROLLING_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const NEW_ACCOUNT_REWARD_EVALUATION_WINDOW_MS = 60 * 60 * 1000;

function getCurrentUtcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function hasSignupBonusRecord(executor: BalanceExecutor, userId: string): Promise<boolean> {
  const [[legacy], [ledger]] = await Promise.all([
    executor
      .select({ value: count() })
      .from(creditRecords)
      .where(and(eq(creditRecords.userId, userId), eq(creditRecords.type, "signup_bonus"))),
    executor
      .select({ value: count() })
      .from(balanceLedger)
      .where(and(eq(balanceLedger.userId, userId), eq(balanceLedger.type, "signup_bonus"))),
  ]);

  return (legacy?.value ?? 0) > 0 || (ledger?.value ?? 0) > 0;
}

async function hasEvaluatedSignupBonusEvent(
  executor: BalanceExecutor,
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
  executor: BalanceExecutor,
  userId: string,
): Promise<{ createdAt: Date; signupBonusEvaluatedAt: Date | null }> {
  const result = await executor.execute(sql`
    SELECT id, created_at, signup_bonus_evaluated_at
    FROM "user"
    WHERE id = ${userId}
    FOR UPDATE
  `);
  const [row] = result as unknown as Array<{
    created_at: Date | string;
    signup_bonus_evaluated_at: Date | string | null;
  }>;
  if (!row) throw new Error("User not found");
  const createdAt = row.created_at instanceof Date ? row.created_at : new Date(row.created_at);
  const signupBonusEvaluatedAt =
    row.signup_bonus_evaluated_at == null
      ? null
      : row.signup_bonus_evaluated_at instanceof Date
        ? row.signup_bonus_evaluated_at
        : new Date(row.signup_bonus_evaluated_at);
  return { createdAt, signupBonusEvaluatedAt };
}

async function markSignupBonusEvaluated(executor: BalanceExecutor, userId: string): Promise<void> {
  await executor
    .update(user)
    .set({ signupBonusEvaluatedAt: new Date() })
    .where(and(eq(user.id, userId), isNull(user.signupBonusEvaluatedAt)));
}

export function hasSignupRewardEventCookie(c: Context): boolean {
  return Boolean(getCookie(c, SIGNUP_REWARD_EVENT_COOKIE));
}

async function lockSignupBonusIpCaps(executor: BalanceExecutor, ipHash: string): Promise<void> {
  const lockKey = `signup_bonus_ip:${ipHash}`;
  await executor.execute(sql`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `);
}

async function lockSignupBonusEmailIdentity(
  executor: BalanceExecutor,
  emailHash: string,
): Promise<void> {
  const lockKey = `signup_bonus_email:${emailHash}`;
  await executor.execute(sql`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})::bigint)
  `);
}

async function findPendingSignupRewardEvent(input: {
  executor: BalanceExecutor;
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
  executor: BalanceExecutor,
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
  executor: BalanceExecutor,
  canonicalEmail: string,
): Promise<{ userId: string } | null> {
  const domain = getEmailDomain(canonicalEmail);
  if (!domain) return null;

  const domains = domain === "gmail.com" ? ["gmail.com", "googlemail.com"] : [domain];
  const domainMatch = inArray(sql<string>`lower(split_part(${user.email}, '@', 2))`, domains);
  const [legacyRows, ledgerRows] = await Promise.all([
    executor
      .select({ userId: user.id, email: user.email })
      .from(creditRecords)
      .innerJoin(user, eq(user.id, creditRecords.userId))
      .where(and(eq(creditRecords.type, "signup_bonus"), domainMatch)),
    executor
      .select({ userId: user.id, email: user.email })
      .from(balanceLedger)
      .innerJoin(user, eq(user.id, balanceLedger.userId))
      .where(and(eq(balanceLedger.type, "signup_bonus"), domainMatch)),
  ]);

  return (
    [...legacyRows, ...ledgerRows].find(
      (row) => canonicalizeEmailForReward(row.email) === canonicalEmail,
    ) ?? null
  );
}

async function countGrantedSignupBonusesForIp(
  executor: BalanceExecutor,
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
  executor: BalanceExecutor;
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
 * Evaluates a signup bonus reward for the current request.
 *
 * This is intentionally non-throwing for authenticated user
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
      const { createdAt: userCreatedAt, signupBonusEvaluatedAt } =
        await lockUserForSignupBonusEvaluation(tx, userId);
      const alreadyEvaluated =
        signupBonusEvaluatedAt !== null ||
        (await hasSignupBonusRecord(tx, userId)) ||
        (await hasEvaluatedSignupBonusEvent(tx, userId));

      let event = await findPendingSignupRewardEvent({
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
        if (signupBonusEvaluatedAt === null) {
          await markSignupBonusEvaluated(tx, userId);
        }
        return;
      }

      if (!event) {
        // Keep the existing new-account window; historical rewards are handled manually.
        if (Date.now() - userCreatedAt.getTime() > NEW_ACCOUNT_REWARD_EVALUATION_WINDOW_MS) {
          await markSignupBonusEvaluated(tx, userId);
          return;
        }
        [event] = await tx
          .insert(rewardEvents)
          .values({
            type: "signup_bonus",
            status: "processing",
            amount: 0,
            userId,
            emailHash,
            ipHash: requestIpHash,
          })
          .returning();
        if (!event) throw new Error("Failed to create signup reward event");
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
        await markSignupBonusEvaluated(tx, userId);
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
        await markSignupBonusEvaluated(tx, userId);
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
        await markSignupBonusEvaluated(tx, userId);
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
        await markSignupBonusEvaluated(tx, userId);
        return;
      }

      const grantTime = new Date();

      await addBalance(
        {
          userId,
          amountMicroUsd: SIGNUP_BONUS_MICRO_USD,
          type: "signup_bonus",
          metadata: { rewardEventId: event.id, ipHash: eventIpHash },
        },
        tx,
      );

      await tx
        .update(rewardEvents)
        .set({
          status: "granted",
          userId,
          amount: 0,
          metadata: { amountMicroUsd: SIGNUP_BONUS_MICRO_USD },
          emailHash,
          ipHash: eventIpHash,
          qualifiedAt: grantTime,
          updatedAt: grantTime,
        })
        .where(eq(rewardEvents.id, event.id));

      await markSignupBonusEvaluated(tx, userId);
    });
  } catch (error) {
    console.error(`Failed to evaluate signup bonus for ${userId}:`, error);
  } finally {
    deleteCookie(c, SIGNUP_REWARD_EVENT_COOKIE, { path: "/" });
  }
}
