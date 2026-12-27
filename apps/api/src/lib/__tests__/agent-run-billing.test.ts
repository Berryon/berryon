import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentRuns, agentRunUsage, agentSteps, balanceLedger, user } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";

vi.mock("../../sentry", () => ({
  Sentry: { captureMessage: vi.fn(), captureException: vi.fn() },
}));

const { Sentry } = await import("../../sentry");
const {
  chargeBrandManualExtraction,
  isAgentRunBalanceBlocked,
  settleAgentRunCharge,
  sweepAgentRunCharges,
} = await import("../agent-run-billing");
const { recordAgentRunUsage } = await import("../agent-run-usage");

// Tuesday 2026-12-08: 02:30 UTC is peak, 12:00 UTC is off-peak.
const PEAK = "2026-12-08T02:30:00.000Z";
const OFF_PEAK = "2026-12-08T12:00:00.000Z";

const previousSelfHostMode = process.env.SELF_HOST_MODE;
beforeEach(() => {
  process.env.SELF_HOST_MODE = "false";
  vi.mocked(Sentry.captureMessage).mockClear();
});
afterEach(() => {
  if (previousSelfHostMode === undefined) delete process.env.SELF_HOST_MODE;
  else process.env.SELF_HOST_MODE = previousSelfHostMode;
});

async function createRun(input: {
  balanceMicroUsd?: number;
  status?: "running" | "completed" | "failed" | "cancelled" | "awaiting_input";
  billingStatus?: "pending" | "charged" | "exempt" | null;
}) {
  const owner = await createTestUser({ balanceMicroUsd: input.balanceMicroUsd ?? 1_000_000 });
  const project = await createTestProject(owner.id);
  const [run] = await db
    .insert(agentRuns)
    .values({
      projectId: project.id,
      userId: owner.id,
      status: input.status ?? "completed",
      model: "deepseek-flash",
      billingStatus: input.billingStatus === undefined ? "pending" : input.billingStatus,
    })
    .returning({ id: agentRuns.id });
  return { runId: run.id, userId: owner.id, projectId: project.id };
}

async function addStep(
  runId: string,
  turnIndex: number,
  usage: Record<string, unknown>,
  model = "deepseek-flash",
  responseContent: Record<string, unknown> = {},
) {
  await db.insert(agentSteps).values({
    runId,
    turnIndex,
    provider: "deepseek",
    model,
    usage,
    responseContent: {
      modelToolUseBlocks: [{ toolCallId: "a" }, { toolCallId: "b" }],
      ...responseContent,
    },
  });
}

async function balanceOf(userId: string) {
  const [row] = await db
    .select({ balance: user.balanceMicroUsd })
    .from(user)
    .where(eq(user.id, userId));
  return row.balance;
}

function ledgerOf(userId: string) {
  return db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId));
}

async function runRow(runId: string) {
  const [row] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
  return row;
}

describe("settleAgentRunCharge", () => {
  it("charges every step at its own time and writes one ledger entry with the breakdown", async () => {
    const { runId, userId, projectId } = await createRun({});
    // Off-peak flash: 10,000 × 0.003 + 20,000 × 0.15 + 1,000 × 0.6 = 30 + 3,000 + 600 µ$
    await addStep(runId, 0, {
      inputTokens: 30_000,
      cacheReadInputTokens: 10_000,
      cacheMissInputTokens: 20_000,
      outputTokens: 1_000,
      reasoningTokens: 400,
      calledAt: OFF_PEAK,
    });
    // Peak flash: 2,000 × 0.3 + 500 × 1.2 = 600 + 600 µ$
    await addStep(runId, 1, { inputTokens: 2_000, outputTokens: 500, calledAt: PEAK });
    await recordAgentRunUsage({
      runId,
      source: "output_review",
      identity: { provider: "deepseek", model: "deepseek-flash" },
      usage: { inputTokens: 1_000, cacheReadInputTokens: 0, cacheMissInputTokens: 1_000 },
    });
    await recordAgentRunUsage({ runId, source: "web_search", requests: 1 });
    await recordAgentRunUsage({ runId, source: "web_fetch", requests: 1 });

    const result = await settleAgentRunCharge(runId);

    // The review ran "now", so its rate depends on the clock; derive it from the entry.
    const [entry] = await ledgerOf(userId);
    const metadata = entry.metadata as Record<string, any>;
    const reviewCost = metadata.modelCalls[0].costMicroUsd as number;
    expect([150, 300]).toContain(reviewCost);
    // The balance is charged the DeepSeek list cost plus the 20% usage margin.
    const expected = Math.round((3_630 + 1_200 + reviewCost + 1_500) * 1.2);
    expect(result).toEqual({ chargedMicroUsd: expected, followUp: false });
    expect(entry).toMatchObject({
      type: "agent_run",
      amountMicroUsd: -expected,
      balanceBeforeMicroUsd: 1_000_000,
      balanceAfterMicroUsd: 1_000_000 - expected,
    });
    expect(metadata).toMatchObject({
      agentRunId: runId,
      projectId,
      runStatus: "completed",
      steps: [
        {
          turnIndex: 0,
          peak: false,
          cacheHitInputTokens: 10_000,
          cacheMissInputTokens: 20_000,
          outputTokens: 1_000,
          reasoningTokens: 400,
          toolCalls: 2,
          costMicroUsd: 3_630,
        },
        { turnIndex: 1, peak: true, cacheMissInputTokens: 2_000, costMicroUsd: 1_200 },
      ],
      modelCalls: [{ source: "output_review", cacheMissInputTokens: 1_000 }],
      webRequests: { search: 1, fetch: 1, costMicroUsd: 1_500 },
    });
    expect(await balanceOf(userId)).toBe(1_000_000 - expected);
    expect(await runRow(runId)).toMatchObject({
      billingStatus: "charged",
      chargedMicroUsd: expected,
    });
  });

  it.each(["cancelled", "failed"] as const)(
    "audits unbilled memory alongside charged work on a %s run",
    async (status) => {
      const { runId, userId } = await createRun({ status });
      await addStep(runId, 0, { inputTokens: 100_000, outputTokens: 0, calledAt: OFF_PEAK });
      await recordAgentRunUsage({
        runId,
        source: "project_memory",
        identity: { provider: "deepseek", model: "deepseek-flash" },
        usage: { inputTokens: 1_000, outputTokens: 700 },
      });
      expect(await settleAgentRunCharge(runId)).toEqual({
        chargedMicroUsd: 18_000,
        followUp: false,
      });
      expect(await settleAgentRunCharge(runId)).toBeNull();
      expect(await ledgerOf(userId)).toMatchObject([
        {
          metadata: {
            modelCalls: [],
            excludedModelCalls: [{ source: "project_memory", outputTokens: 700 }],
          },
        },
      ]);
    },
  );

  it("charges a run only once, however often settlement is retried", async () => {
    const { runId, userId } = await createRun({});
    await addStep(runId, 0, { inputTokens: 100_000, outputTokens: 0, calledAt: OFF_PEAK });

    const results = await Promise.all([
      settleAgentRunCharge(runId),
      settleAgentRunCharge(runId),
      settleAgentRunCharge(runId),
    ]);
    expect(results.filter(Boolean)).toEqual([{ chargedMicroUsd: 18_000, followUp: false }]);
    expect(await settleAgentRunCharge(runId)).toBeNull();
    expect(await ledgerOf(userId)).toHaveLength(1);
    expect(await balanceOf(userId)).toBe(982_000);
  });

  it("excludes steps rejected by output checks from the charge and lists them for audit", async () => {
    const { runId, userId } = await createRun({ status: "completed" });
    // A Mastra processor retry persisted before the discarded flag existed.
    await addStep(
      runId,
      0,
      { inputTokens: 100_000, outputTokens: 0, calledAt: OFF_PEAK },
      undefined,
      {
        providerFinishReason: "retry",
      },
    );
    // The final rejected step of a run whose corrections ran out.
    await addStep(
      runId,
      1,
      { inputTokens: 50_000, outputTokens: 0, calledAt: OFF_PEAK },
      undefined,
      {
        providerFinishReason: "tripwire",
        discarded: true,
      },
    );
    // A rejected step whose text was still delivered is charged.
    await addStep(
      runId,
      2,
      { inputTokens: 10_000, outputTokens: 0, calledAt: OFF_PEAK },
      undefined,
      {
        providerFinishReason: "tripwire",
        discarded: false,
      },
    );

    // Only step 2 is charged: 10,000 × 0.15 µ$ list price plus the 20% usage margin.
    expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 1_800, followUp: false });
    const [entry] = await ledgerOf(userId);
    const metadata = entry.metadata as Record<string, any>;
    expect(metadata.steps).toEqual([
      expect.objectContaining({ turnIndex: 2, costMicroUsd: 1_500 }),
    ]);
    expect(metadata.excludedSteps).toEqual([
      expect.objectContaining({
        turnIndex: 0,
        cacheMissInputTokens: 100_000,
        costMicroUsd: 15_000,
      }),
      expect.objectContaining({ turnIndex: 1, cacheMissInputTokens: 50_000, costMicroUsd: 7_500 }),
    ]);
    expect(await balanceOf(userId)).toBe(1_000_000 - 1_800);
    // Usage stays on the step rows for observability.
    const rows = await db
      .select({ usage: agentSteps.usage })
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId));
    expect(rows).toHaveLength(3);
    expect(rows.every((row) => row.usage !== null)).toBe(true);
  });

  it("does not charge a failed run whose only step was rejected", async () => {
    const { runId, userId } = await createRun({ status: "failed" });
    await addStep(
      runId,
      0,
      { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK },
      undefined,
      {
        discarded: true,
      },
    );
    expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 0, followUp: false });
    expect(await ledgerOf(userId)).toHaveLength(0);
  });

  it("lets a run take the balance negative", async () => {
    const { runId, userId } = await createRun({ balanceMicroUsd: 1_000 });
    await addStep(runId, 0, { inputTokens: 100_000, outputTokens: 0, calledAt: OFF_PEAK });

    await settleAgentRunCharge(runId);

    expect(await balanceOf(userId)).toBe(-17_000);
    expect(await isAgentRunBalanceBlocked(userId)).toBe(true);
  });

  it("charges failed and cancelled runs but waits for paused or running ones", async () => {
    for (const status of ["failed", "cancelled"] as const) {
      const { runId } = await createRun({ status });
      await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
      expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 180, followUp: false });
    }
    for (const status of ["running", "awaiting_input"] as const) {
      const { runId, userId } = await createRun({ status });
      await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
      expect(await settleAgentRunCharge(runId)).toBeNull();
      expect(await ledgerOf(userId)).toHaveLength(0);
      expect((await runRow(runId)).billingStatus).toBe("pending");
    }
  });

  it("never charges runs from before billing or exempt runs", async () => {
    for (const billingStatus of [null, "exempt"] as const) {
      const { runId, userId } = await createRun({ billingStatus });
      await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
      expect(await settleAgentRunCharge(runId)).toBeNull();
      expect(await ledgerOf(userId)).toHaveLength(0);
    }
  });

  it("marks a run with no usage charged without writing a ledger entry", async () => {
    const { runId, userId } = await createRun({});
    expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 0, followUp: false });
    expect(await ledgerOf(userId)).toHaveLength(0);
    expect(await runRow(runId)).toMatchObject({ billingStatus: "charged", chargedMicroUsd: 0 });
  });

  it("bills an unknown model at the highest rate and reports it", async () => {
    const { runId, userId } = await createRun({});
    // Highest known rate is deepseek-v4-pro at peak: 1,000 × 1.32 µ$
    await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK }, "mystery");

    expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 1_584, followUp: false });
    const [entry] = await ledgerOf(userId);
    expect(entry.metadata).toMatchObject({ unknownModels: ["deepseek/mystery"] });
    expect(Sentry.captureMessage).toHaveBeenCalledWith(
      expect.stringContaining("deepseek/mystery"),
      expect.objectContaining({ level: "error" }),
    );
  });

  it("settles usage recorded after the run was charged in a follow-up entry", async () => {
    const { runId, userId } = await createRun({});
    await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
    await settleAgentRunCharge(runId);
    await recordAgentRunUsage({ runId, source: "web_search", requests: 2 });

    expect(await settleAgentRunCharge(runId)).toEqual({ chargedMicroUsd: 1_800, followUp: true });
    expect(await settleAgentRunCharge(runId)).toBeNull();
    const entries = await ledgerOf(userId);
    expect(entries.map((entry) => entry.amountMicroUsd).sort()).toEqual([-180, -1_800]);
    expect((await runRow(runId)).chargedMicroUsd).toBe(1_980);
  });

  it("does nothing in self-host mode", async () => {
    const { runId, userId } = await createRun({ balanceMicroUsd: 0 });
    await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
    process.env.SELF_HOST_MODE = "true";

    await recordAgentRunUsage({ runId, source: "web_search", requests: 1 });
    expect(await settleAgentRunCharge(runId)).toBeNull();
    expect(await isAgentRunBalanceBlocked(userId)).toBe(false);
    expect(await db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId))).toEqual([]);
    expect(await ledgerOf(userId)).toHaveLength(0);
  });
});

describe("sweepAgentRunCharges", () => {
  it("settles terminal runs that ended outside the runtime once the grace period passes", async () => {
    const { runId, userId } = await createRun({ status: "cancelled" });
    const fresh = await createRun({ status: "cancelled" });
    await addStep(runId, 0, { inputTokens: 1_000, outputTokens: 0, calledAt: OFF_PEAK });
    await db
      .update(agentRuns)
      .set({ updatedAt: sql`now() - interval '20 minutes'` })
      .where(eq(agentRuns.id, runId));

    expect(await sweepAgentRunCharges()).toBeGreaterThanOrEqual(1);
    expect((await ledgerOf(userId))[0]?.amountMicroUsd).toBe(-180);
    expect((await runRow(fresh.runId)).billingStatus).toBe("pending");
  });
});

describe("isAgentRunBalanceBlocked", () => {
  it("blocks a new run at a zero balance and allows it above zero", async () => {
    expect(await isAgentRunBalanceBlocked((await createTestUser({ balanceMicroUsd: 0 })).id)).toBe(
      true,
    );
    expect(await isAgentRunBalanceBlocked((await createTestUser({ balanceMicroUsd: 1 })).id)).toBe(
      false,
    );
  });
});

describe("chargeBrandManualExtraction", () => {
  it("writes its own ledger entry at list price plus the usage margin", async () => {
    const owner = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const charged = await chargeBrandManualExtraction({
      userId: owner.id,
      identity: { provider: "deepseek", model: "deepseek-flash" },
      usage: { inputTokens: 10_000, outputTokens: 1_000 },
      at: new Date(OFF_PEAK),
    });
    // (10,000 × 0.15 + 1,000 × 0.6) × 1.2
    expect(charged).toBe(2_520);
    const [entry] = await ledgerOf(owner.id);
    expect(entry).toMatchObject({ type: "brand_manual_extraction", amountMicroUsd: -2_520 });
  });
});
