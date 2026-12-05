import { zValidator } from "@hono/zod-validator";
import {
  type DevPlanStateInput,
  devPlanStateSchema,
  getPlanEntitlements,
  type PlanTier,
  SIGNUP_BONUS_CREDITS,
  type SubscriptionBillingInterval,
  type SubscriptionStatus,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import { user } from "../db/schema";
import { env } from "../env";
import {
  DECOMPOSE_LAB_NUM_LAYERS,
  DECOMPOSE_LAB_PROCESSING_MODES,
  DECOMPOSE_LAB_STRATEGIES,
  type DecomposeLabNumLayers,
  runDecomposeLabExperiment,
} from "../lib/decompose-lab";
import { ensureDecomposeLabSamples } from "../lib/decompose-lab-samples";
import { localDesignEvalFaultEnabled } from "../lib/design-eval-fault";
import { formatLocalDate } from "../lib/local-date";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { createEditTextLabRoute } from "./dev/edit-text-lab";
import { createLayerAgentLabRoute } from "./dev/layer-agent-lab";

type DevPlanStateResult = {
  userId: string;
  tier: PlanTier;
  effectiveTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  billingInterval: SubscriptionBillingInterval | null;
  cancelAtPeriodEnd: boolean;
  dailyBalance: number;
  subscriptionBalance: number;
  permanentBalance: number;
  credits: number;
  currentPeriodEnd: Date | null;
};

async function requireDevEnvironment(c: Context, next: Next) {
  if (env.NODE_ENV === "production") {
    return errors.notFound(c);
  }
  await next();
}

function addMonths(date: Date, months: number) {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

function getBalanceForPreset(max: number, preset: DevPlanStateInput["balancePreset"]) {
  switch (preset) {
    case "empty":
      return 0;
    case "half":
      return Math.floor(max / 2);
    case "full":
      return max;
  }
}

function getSubscriptionStatus(input: DevPlanStateInput): SubscriptionStatus {
  if (input.tier === "free") return "inactive";
  return input.scenario === "past_due" ? "past_due" : "active";
}

function getEffectiveTier(input: DevPlanStateInput): PlanTier {
  if (input.tier === "free") return "free";
  return input.scenario === "past_due" ? "free" : input.tier;
}

const decomposeLabRequestSchema = z.object({
  imageUrl: z.string().url(),
  strategies: z
    .array(z.enum(DECOMPOSE_LAB_STRATEGIES))
    .min(1)
    .max(DECOMPOSE_LAB_STRATEGIES.length)
    .default([...DECOMPOSE_LAB_STRATEGIES]),
  numLayers: z
    .number()
    .int()
    .refine((value) => DECOMPOSE_LAB_NUM_LAYERS.includes(value as DecomposeLabNumLayers), {
      message: "numLayers must be an integer from 2 to 8",
    })
    .default(4),
  processingMode: z.enum(DECOMPOSE_LAB_PROCESSING_MODES).default("fast"),
});

export async function applyDevPlanState(
  userId: string,
  input: DevPlanStateInput,
): Promise<DevPlanStateResult> {
  const [account] = await db
    .select({ id: user.id, timezone: user.timezone })
    .from(user)
    .where(eq(user.id, userId));
  if (!account) throw new Error("User not found");

  const now = new Date();
  const isPaidTier = input.tier !== "free";
  const effectiveTier = getEffectiveTier(input);
  const subscriptionStatus = getSubscriptionStatus(input);
  const billingInterval = isPaidTier ? input.billingInterval : null;
  const currentPeriodStart = isPaidTier ? now : null;
  const currentPeriodEnd = isPaidTier
    ? addMonths(now, input.billingInterval === "annual" ? 12 : 1)
    : null;
  const dailyBalance = 0;
  const monthlyCredits =
    effectiveTier === "free" ? 0 : getPlanEntitlements(effectiveTier).monthlyCredits;
  const subscriptionBalance = getBalanceForPreset(monthlyCredits, input.balancePreset);
  const permanentBalance =
    effectiveTier === "free" ? getBalanceForPreset(SIGNUP_BONUS_CREDITS, input.balancePreset) : 0;
  const credits = dailyBalance + subscriptionBalance + permanentBalance;
  const todayLocal = formatLocalDate(now, account.timezone);

  const [updated] = await db
    .update(user)
    .set({
      planTier: input.tier,
      subscriptionStatus,
      subscriptionBillingInterval: billingInterval,
      subscriptionCurrentPeriodStart: currentPeriodStart,
      subscriptionCurrentPeriodEnd: currentPeriodEnd,
      subscriptionCancelAtPeriodEnd: isPaidTier && input.scenario === "canceling",
      subscriptionGrantedAt: effectiveTier === "free" ? null : todayLocal,
      dailyGrantedAt: todayLocal,
      dailyBalance,
      subscriptionBalance,
      permanentBalance,
      credits,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      updatedAt: now,
    })
    .where(eq(user.id, userId))
    .returning({
      id: user.id,
      planTier: user.planTier,
      subscriptionStatus: user.subscriptionStatus,
      subscriptionBillingInterval: user.subscriptionBillingInterval,
      subscriptionCancelAtPeriodEnd: user.subscriptionCancelAtPeriodEnd,
      subscriptionCurrentPeriodEnd: user.subscriptionCurrentPeriodEnd,
      dailyBalance: user.dailyBalance,
      subscriptionBalance: user.subscriptionBalance,
      permanentBalance: user.permanentBalance,
      credits: user.credits,
    });

  if (!updated) throw new Error("User not found");

  return {
    userId: updated.id,
    tier: updated.planTier,
    effectiveTier,
    subscriptionStatus: updated.subscriptionStatus,
    billingInterval: updated.subscriptionBillingInterval,
    cancelAtPeriodEnd: updated.subscriptionCancelAtPeriodEnd,
    dailyBalance: updated.dailyBalance,
    subscriptionBalance: updated.subscriptionBalance,
    permanentBalance: updated.permanentBalance,
    credits: updated.credits,
    currentPeriodEnd: updated.subscriptionCurrentPeriodEnd,
  };
}

const devRoute = new Hono()
  .get("/design-eval", (c) =>
    process.env.NODE_ENV === "development"
      ? ok(c, { version: 1, fault: localDesignEvalFaultEnabled() })
      : errors.notFound(c),
  )
  .post(
    "/plan-state",
    requireDevEnvironment,
    requireAdmin,
    zValidator("json", devPlanStateSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      try {
        const result = await applyDevPlanState(session.user.id, c.req.valid("json"));
        return ok(c, result);
      } catch (error) {
        if (error instanceof Error && error.message === "User not found") {
          return errors.notFound(c, "User not found");
        }
        throw error;
      }
    },
  )
  .get("/decompose-lab/samples", requireDevEnvironment, requireAdmin, async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    try {
      const samples = await ensureDecomposeLabSamples(c.var.r2Service);
      return ok(c, { samples });
    } catch (error) {
      if (error instanceof Error && error.message === "R2 storage is not configured") {
        return errors.serviceUnavailable(c, "R2 storage is not configured");
      }
      throw error;
    }
  })
  .post(
    "/decompose-lab/run",
    requireDevEnvironment,
    requireAdmin,
    zValidator("json", decomposeLabRequestSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      const data = c.req.valid("json");
      const result = await runDecomposeLabExperiment({
        ...data,
        numLayers: data.numLayers as DecomposeLabNumLayers,
        aiService: c.var.aiService,
      });
      return ok(c, result);
    },
  )
  .route("/layer-agent-lab", createLayerAgentLabRoute({ requireDevEnvironment }))
  .route("/edit-text-lab", createEditTextLabRoute({ requireDevEnvironment }));

export default devRoute;
