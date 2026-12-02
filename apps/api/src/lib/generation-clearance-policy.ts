import { type GenerationClearanceReason, isPaidPlanTier } from "@repo/shared";
import { and, desc, eq, exists, gt, lt } from "drizzle-orm";
import { db } from "../db";
import { generationTasks, orders, user } from "../db/schema";
import { env } from "../env";

export const generationClearancePolicy = {
  trustedAgeMs: 7 * 24 * 60 * 60 * 1000,
  trustedGenerationDays: 2,
  velocityWindowMs: 10 * 60 * 1000,
  velocityThreshold: 30,
};

type Scope = "app" | "marketing";
function sessionExemption(sessionId: string, scope: Scope) {
  if (sessionId.startsWith("automation-session-")) return "automation";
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

async function hasTrustedGenerationHistory(userId: string) {
  let before: Date | undefined;
  for (let day = 0; day < generationClearancePolicy.trustedGenerationDays; day++) {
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
  const exemption = sessionExemption(sessionId, scope);
  if (exemption) return { required: false, reason: exemption };

  const now = Date.now();
  const [account] = await db
    .select({
      plan: user.planTier,
      status: user.subscriptionStatus,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      purchased: exists(
        db
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(eq(orders.userId, userId), eq(orders.status, "completed"), gt(orders.amount, 0)),
          ),
      ),
      highVelocity: exists(
        db
          .select({ id: generationTasks.id })
          .from(generationTasks)
          .where(
            and(
              eq(generationTasks.userId, userId),
              gt(
                generationTasks.createdAt,
                new Date(now - generationClearancePolicy.velocityWindowMs),
              ),
            ),
          )
          .offset(generationClearancePolicy.velocityThreshold),
      ),
    })
    .from(user)
    .where(eq(user.id, userId));
  if (account?.purchased || (account?.status === "active" && isPaidPlanTier(account.plan)))
    return { required: false, reason: "paid" };
  if (account?.highVelocity) return { required: true, reason: "high_velocity" };
  if (
    account?.emailVerified &&
    now - account.createdAt.getTime() >= generationClearancePolicy.trustedAgeMs &&
    (await hasTrustedGenerationHistory(userId))
  )
    return { required: false, reason: "trusted" };
  return { required: true, reason: "new_account" };
}
