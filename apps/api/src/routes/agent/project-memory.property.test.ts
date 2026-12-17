import { eq } from "drizzle-orm";
import fc from "fast-check";
import { expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentRuns, balanceLedger } from "../../db/schema";
import { settleAgentRunCharge } from "../../lib/agent-run-billing";
import { recordAgentRunUsage } from "../../lib/agent-run-usage";
import { createTestProject, createTestUser } from "../../test/setup";

it("never charges a cancelled run for preflight or late project memory", async () => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  try {
    const owner = await createTestUser({ balanceMicroUsd: 1000000 });
    const project = await createTestProject(owner.id);
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        fc.integer({ min: 100, max: 100000 }),
        async (late, tokens) => {
          const [run] = await db
            .insert(agentRuns)
            .values({
              userId: owner.id,
              projectId: project.id,
              status: "cancelled",
              billingStatus: "pending",
            })
            .returning();
          if (late) await settleAgentRunCharge(run.id);
          await recordAgentRunUsage({
            runId: run.id,
            source: "project_memory",
            identity: { provider: "deepseek", model: "deepseek-flash" },
            usage: { inputTokens: tokens, outputTokens: tokens },
          });
          expect((await settleAgentRunCharge(run.id))?.chargedMicroUsd).toBe(0);
          expect(await settleAgentRunCharge(run.id)).toBeNull();
        },
      ),
      { numRuns: 12 },
    );
    expect(
      await db.select().from(balanceLedger).where(eq(balanceLedger.userId, owner.id)),
    ).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});
