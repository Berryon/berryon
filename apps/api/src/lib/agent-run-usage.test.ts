import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db";
import { agentRuns, agentRunUsage } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";

vi.mock("../sentry", () => ({
  Sentry: { captureMessage: vi.fn(), captureException: vi.fn() },
}));

const { Sentry } = await import("../sentry");
const { recordAgentRunUsage } = await import("./agent-run-usage");

const previousSelfHostMode = process.env.SELF_HOST_MODE;
beforeEach(() => {
  process.env.SELF_HOST_MODE = "false";
});
afterEach(() => {
  if (previousSelfHostMode === undefined) delete process.env.SELF_HOST_MODE;
  else process.env.SELF_HOST_MODE = previousSelfHostMode;
});

async function createRun() {
  const owner = await createTestUser();
  const project = await createTestProject(owner.id);
  const [run] = await db
    .insert(agentRuns)
    .values({ projectId: project.id, userId: owner.id, status: "running" })
    .returning({ id: agentRuns.id });
  return run.id;
}

function usageOf(runId: string) {
  return db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId));
}

describe("recordAgentRunUsage", () => {
  it("stores model usage with its call time and web requests as counts", async () => {
    const runId = await createRun();
    await recordAgentRunUsage({
      runId,
      source: "output_review",
      identity: { provider: "deepseek", model: "deepseek-flash" },
      usage: { inputTokens: 10, outputTokens: 2 },
    });
    await recordAgentRunUsage({ runId, source: "web_fetch", requests: 1 });

    const rows = await usageOf(runId);
    expect(rows).toHaveLength(2);
    const review = rows.find((row) => row.source === "output_review");
    expect(review).toMatchObject({ provider: "deepseek", model: "deepseek-flash", requests: 0 });
    expect(review?.usage).toMatchObject({ inputTokens: 10, calledAt: expect.any(String) });
    expect(rows.find((row) => row.source === "web_fetch")).toMatchObject({
      requests: 1,
      usage: null,
      settledAt: null,
    });
  });

  it("reports a failed write instead of throwing", async () => {
    await expect(
      recordAgentRunUsage({ runId: crypto.randomUUID(), source: "web_search", requests: 1 }),
    ).resolves.toBeUndefined();
    expect(Sentry.captureException).toHaveBeenCalled();
  });

  it("records nothing in self-host mode", async () => {
    const runId = await createRun();
    process.env.SELF_HOST_MODE = "true";
    await recordAgentRunUsage({ runId, source: "web_search", requests: 1 });
    expect(await usageOf(runId)).toEqual([]);
  });
});
