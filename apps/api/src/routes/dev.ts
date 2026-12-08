import { zValidator } from "@hono/zod-validator";
import { devBalanceStateSchema, usdToMicroUsd } from "@repo/shared";
import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import { user } from "../db/schema";
import { env } from "../env";
import { getLockedBalanceMicroUsd, writeLedgerEntry } from "../lib/balance-service";
import {
  DECOMPOSE_LAB_NUM_LAYERS,
  DECOMPOSE_LAB_PROCESSING_MODES,
  DECOMPOSE_LAB_STRATEGIES,
  type DecomposeLabNumLayers,
  runDecomposeLabExperiment,
} from "../lib/decompose-lab";
import { ensureDecomposeLabSamples } from "../lib/decompose-lab-samples";
import { localDesignEvalFaultEnabled } from "../lib/design-eval-fault";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { createEditTextLabRoute } from "./dev/edit-text-lab";
import { createLayerAgentLabRoute } from "./dev/layer-agent-lab";

async function requireDevEnvironment(c: Context, next: Next) {
  if (env.NODE_ENV === "production") {
    return errors.notFound(c);
  }
  await next();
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

/**
 * Sets the account balance to an exact amount, writing the difference as a
 * manual grant so the ledger stays consistent.
 */
export async function applyDevBalanceState(userId: string, balanceMicroUsd: number) {
  return db.transaction(async (tx) => {
    const before = await getLockedBalanceMicroUsd(tx, userId);
    const delta = balanceMicroUsd - before;
    if (delta !== 0) {
      await tx
        .update(user)
        .set({ balanceMicroUsd, updatedAt: new Date() })
        .where(eq(user.id, userId));
      await writeLedgerEntry(tx, {
        userId,
        type: "manual_grant",
        amountMicroUsd: delta,
        balanceBeforeMicroUsd: before,
        balanceAfterMicroUsd: balanceMicroUsd,
        metadata: { reason: "dev_balance_state" },
      });
    }
    return { userId, balanceMicroUsd };
  });
}

const devRoute = new Hono()
  .get("/design-eval", (c) =>
    process.env.NODE_ENV === "development"
      ? ok(c, { version: 1, fault: localDesignEvalFaultEnabled() })
      : errors.notFound(c),
  )
  .post(
    "/balance-state",
    requireDevEnvironment,
    requireAdmin,
    zValidator("json", devBalanceStateSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);

      try {
        const result = await applyDevBalanceState(
          session.user.id,
          usdToMicroUsd(c.req.valid("json").balanceUsd),
        );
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
