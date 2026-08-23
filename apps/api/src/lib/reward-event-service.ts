import { createHmac } from "node:crypto";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import type { CookieOptions } from "hono/utils/cookie";
import { db } from "../db";
import { rewardEvents } from "../db/schema";
import { env } from "../env";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "./email-risk";
import type { VerifyTurnstileTokenResult } from "./turnstile-service";

export const SIGNUP_REWARD_EVENT_COOKIE = "berryon_signup_reward_event";

const SIGNUP_REWARD_EVENT_COOKIE_MAX_AGE_SECONDS = 10 * 60;
const SIGNUP_REWARD_EVENT_MAX_AGE_MS = SIGNUP_REWARD_EVENT_COOKIE_MAX_AGE_SECONDS * 1000;

export function hashRewardIdentifier(value: string): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET).update(value).digest("hex");
}

export function getSignupRewardEventCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "Lax",
    secure: env.NODE_ENV === "production",
    maxAge: SIGNUP_REWARD_EVENT_COOKIE_MAX_AGE_SECONDS,
    path: "/",
  };
}

export async function consumeValidPendingSignupRewardEvent(input: {
  eventId?: string | null;
  ip: string;
  email?: string;
  now?: Date;
}): Promise<boolean> {
  if (!input.eventId || input.ip === "unknown") return false;

  const now = input.now ?? new Date();
  const [event] = await db
    .update(rewardEvents)
    .set({
      metadata: sql`coalesce(${rewardEvents.metadata}, '{}'::jsonb) || jsonb_build_object('authConsumedAt', ${now.toISOString()}::text)`,
      updatedAt: now,
    })
    .where(
      and(
        eq(rewardEvents.id, input.eventId),
        eq(rewardEvents.type, "signup_bonus"),
        eq(rewardEvents.status, "pending"),
        eq(rewardEvents.ipHash, hashRewardIdentifier(input.ip)),
        gte(rewardEvents.createdAt, new Date(now.getTime() - SIGNUP_REWARD_EVENT_MAX_AGE_MS)),
        lte(rewardEvents.createdAt, now),
        input.email === undefined
          ? undefined
          : eq(
              rewardEvents.emailHash,
              hashRewardIdentifier(canonicalizeEmailForReward(input.email)),
            ),
        sql`${rewardEvents.metadata}->>'authConsumedAt' is null`,
      ),
    )
    .returning({ id: rewardEvents.id });

  return Boolean(event);
}

type CreatePendingSignupRewardEventInput = {
  email?: string;
  ip: string;
  turnstile: VerifyTurnstileTokenResult;
};

function buildTurnstileMetadata(turnstile: VerifyTurnstileTokenResult): Record<string, unknown> {
  const metadata: Record<string, unknown> = {
    enabled: turnstile.enabled,
  };

  if (turnstile.challengeTs) {
    metadata.challengeTs = turnstile.challengeTs;
  }
  if (turnstile.errorCodes) {
    metadata.errorCodes = turnstile.errorCodes;
  }
  if (turnstile.reason) {
    metadata.reason = turnstile.reason;
  }

  return metadata;
}

export async function createPendingSignupRewardEvent({
  email,
  ip,
  turnstile,
}: CreatePendingSignupRewardEventInput) {
  const emailBlockReason = email ? getRegistrationEmailBlockReason(email) : null;
  const [event] = await db
    .insert(rewardEvents)
    .values({
      type: "signup_bonus",
      status: "pending",
      amount: 0,
      reason: emailBlockReason,
      emailHash: email ? hashRewardIdentifier(canonicalizeEmailForReward(email)) : null,
      ipHash: hashRewardIdentifier(ip),
      turnstileAction: turnstile.action ?? null,
      turnstileHostname: turnstile.hostname ?? null,
      metadata: {
        turnstile: buildTurnstileMetadata(turnstile),
      },
    })
    .returning();

  if (!event) {
    throw new Error("Failed to create signup reward event");
  }

  return event;
}
