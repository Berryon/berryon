import { zValidator } from "@hono/zod-validator";
import { devBalanceStateSchema, usdToMicroUsd } from "@repo/shared";
import { eq } from "drizzle-orm";
import type { Context, Next } from "hono";
import { Hono } from "hono";
import { db } from "../db";
import { user } from "../db/schema";
import { env } from "../env";
import { getLockedBalanceMicroUsd, writeLedgerEntry } from "../lib/balance-service";
import { localDesignEvalFaultEnabled } from "../lib/design-eval-fault";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";

async function requireDevEnvironment(c: Context, next: Next) {
  if (env.NODE_ENV === "production") {
    return errors.notFound(c);
  }
  await next();
}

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
  );

export default devRoute;
