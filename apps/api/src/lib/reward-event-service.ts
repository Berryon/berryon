import { createHmac } from "node:crypto";
import type { CookieOptions } from "hono/utils/cookie";
import { db } from "../db";
import { rewardEvents } from "../db/schema";
import { env } from "../env";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "./email-risk";
import { type NetworkSignals, toNetworkAuditMetadata } from "./network-risk";
import type { VerifyTurnstileTokenResult } from "./turnstile-service";

export const SIGNUP_REWARD_EVENT_COOKIE = "berryon_signup_reward_event";

const SIGNUP_REWARD_EVENT_COOKIE_MAX_AGE_SECONDS = 10 * 60;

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

type CreatePendingSignupRewardEventInput = {
  email?: string;
  ip: string;
  deviceHash?: string | null;
  network?: NetworkSignals;
  turnstile: VerifyTurnstileTokenResult;
};

function buildTurnstileMetadata(turnstile: VerifyTurnstileTokenResult): Record<string, unknown> {
  const metadata: Record<string, unknown> = {
    enabled: turnstile.enabled,
    success: turnstile.success,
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
  deviceHash,
  network,
  turnstile,
}: CreatePendingSignupRewardEventInput) {
  const emailBlockReason = email ? getRegistrationEmailBlockReason(email) : null;
  const networkMeta = network ? toNetworkAuditMetadata(network) : {};
  const [event] = await db
    .insert(rewardEvents)
    .values({
      type: "signup_bonus",
      status: "pending",
      amount: 0,
      reason: emailBlockReason,
      emailHash: email ? hashRewardIdentifier(canonicalizeEmailForReward(email)) : null,
      ipHash: hashRewardIdentifier(ip),
      deviceHash: deviceHash ?? null,
      turnstileAction: turnstile.action ?? null,
      turnstileHostname: turnstile.hostname ?? null,
      metadata: {
        turnstile: buildTurnstileMetadata(turnstile),
        ...(Object.keys(networkMeta).length > 0 ? { network: networkMeta } : {}),
      },
    })
    .returning();

  if (!event) {
    throw new Error("Failed to create signup reward event");
  }

  return event;
}
