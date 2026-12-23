import { type GenerationClearanceReason, PAID_PLAN_TIERS } from "@repo/shared";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "../db";
import { generationTasks, orders, user } from "../db/schema";
import { env } from "../env";
import {
  type GenerationClearanceScope,
  type GenerationClearanceThresholds,
  getSecurityPolicyOverrides,
} from "./security-policy-registry";

export const generationClearancePolicy: GenerationClearanceThresholds = {
  trustedAgeMs: 7 * 24 * 60 * 60 * 1000,
  trustedGenerationDays: 2,
  velocityWindowMs: 10 * 60 * 1000,
  velocityThreshold: 30,
};

function getClearanceThresholds(): GenerationClearanceThresholds {
  return (
    getSecurityPolicyOverrides().generationClearance?.getThresholds?.() ?? generationClearancePolicy
  );
}

type Scope = GenerationClearanceScope;
function sessionExemption(sessionId: string, scope: Scope) {
  const override = getSecurityPolicyOverrides().generationClearance?.getSessionExemption;
  if (override) return override(sessionId, scope);
  if (sessionId.startsWith("automation-session-")) return "automation";
  if (env.SELF_HOST_MODE) return "development";
  if (
    !env.TURNSTILE_SECRET_KEY &&
    (env.NODE_ENV === "development" || (scope === "marketing" && env.NODE_ENV !== "production"))
  )
    return "development";
  return null;
}

// Only sessions that can never need an interactive check may resume unattended.
export function agentClearanceSessionId(sessionId: string) {
  return sessionExemption(sessionId, "app") ? null : sessionId;
}

async function hasTrustedGenerationHistory(userId: string, trustedGenerationDays: number) {
  let before: Date | undefined;
  for (let day = 0; day < trustedGenerationDays; day++) {
    // Seek directly to the preceding UTC day using generation_tasks_user_created_idx.
    const [task] = await db
      .select({ date: generationTasks.createdAt })
      .from(generationTasks)
      .where(
        and(
          eq(generationTasks.userId, userId),
          eq(generationTasks.status, "succeeded"),
          before && lt(generationTasks.createdAt, before),
        ),
      )
      .orderBy(desc(generationTasks.createdAt))
      .limit(1);
    if (!task) return false;
    before = new Date(task.date);
    before.setUTCHours(0, 0, 0, 0);
  }
  return true;
}

export async function requiresGenerationClearance(
  userId: string,
  sessionId: string,
  scope: Scope,
): Promise<{ required: boolean; reason: GenerationClearanceReason }> {
  const customDecision =
    await getSecurityPolicyOverrides().generationClearance?.requiresClearance?.({
      userId,
      sessionId,
      scope,
    });
  if (customDecision) return customDecision;

  const exemption = sessionExemption(sessionId, scope);
  if (exemption) return { required: false, reason: exemption };

  const { velocityWindowMs, velocityThreshold, trustedAgeMs, trustedGenerationDays } =
    getClearanceThresholds();
  // CASE evaluates in order, so paid subscriptions never need either activity lookup.
  // TODO: Exclude refunded or disputed purchases once their webhooks update order status.
  const [account] = await db.execute<{
    reason: "paid" | "purchased" | "high_velocity" | null;
    eligible_for_trust: boolean;
  }>(sql`
    select case
      when ${user.subscriptionStatus} = 'active' and ${inArray(user.planTier, PAID_PLAN_TIERS)} then 'paid'
      when exists (
        select 1 from ${generationTasks}
        where ${generationTasks.userId} = ${user.id}
          and ${generationTasks.createdAt} > statement_timestamp() - ${velocityWindowMs} * interval '1 millisecond'
        offset ${velocityThreshold}
      ) then 'high_velocity'
      when exists (
        select 1 from ${orders} where ${orders.userId} = ${user.id}
          and ${orders.status} = 'completed' and ${orders.amount} > 0
      ) then 'purchased'
    end as reason,
      ${user.emailVerified} and
      ${user.createdAt} <= statement_timestamp() - ${trustedAgeMs} * interval '1 millisecond' as eligible_for_trust
    from ${user} where ${user.id} = ${userId}
  `);
  if (account?.reason)
    return { required: account.reason === "high_velocity", reason: account.reason };
  if (
    account?.eligible_for_trust &&
    (await hasTrustedGenerationHistory(userId, trustedGenerationDays))
  )
    return { required: false, reason: "trusted" };
  return { required: true, reason: "new_account" };
}
