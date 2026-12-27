import { generateText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db";
import { agentRuns, agentRunUsage } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import { AgentRunUsageMeter } from "./usage-meter";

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
  return { runId: run.id };
}

describe("AgentRunUsageMeter", () => {
  it("holds usage until the run exists, then records it", async () => {
    const { runId } = await createRun();
    const meter = new AgentRunUsageMeter();
    await meter.record({ source: "project_memory", usage: { inputTokens: 10, outputTokens: 1 } });
    expect(await db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId))).toEqual([]);

    await meter.bindRun(runId);
    await meter.record({ source: "output_review", usage: { inputTokens: 5 } });

    const rows = await db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId));
    expect(rows.map((row) => row.source).sort()).toEqual(["output_review", "project_memory"]);
  });
});

describe("AgentRunUsageMeter.model", () => {
  it("records a model call's DeepSeek cache split through the middleware", async () => {
    const { runId } = await createRun();
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: "text", text: "ok" }],
        finishReason: { unified: "stop", raw: "stop" },
        warnings: [],
        usage: {
          inputTokens: { total: 1_200, noCache: 200, cacheRead: 1_000, cacheWrite: undefined },
          outputTokens: { total: 80, text: 30, reasoning: 50 },
          raw: {
            prompt_tokens: 1_200,
            completion_tokens: 80,
            prompt_cache_hit_tokens: 1_000,
            prompt_cache_miss_tokens: 200,
          },
        },
      }),
    });
    const metered = new AgentRunUsageMeter(runId).model(
      {
        model,
        identity: { provider: "deepseek", protocol: "openai-responses", model: "deepseek-flash" },
      },
      "copy_verifier",
    );

    await generateText({ model: metered.model, prompt: "check" });

    const [row] = await db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId));
    expect(row).toMatchObject({
      source: "copy_verifier",
      provider: "deepseek",
      model: "deepseek-flash",
      usage: expect.objectContaining({
        inputTokens: 1_200,
        outputTokens: 80,
        cacheReadInputTokens: 1_000,
        cacheMissInputTokens: 200,
        reasoningTokens: 50,
      }),
    });
  });

  it("flushes deferred usage writes durably before settlement barrier", async () => {
    const { runId } = await createRun();
    const meter = new AgentRunUsageMeter(runId, { deferred: true });
    await meter.record({
      source: "output_review",
      identity: { provider: "deepseek", model: "deepseek-flash" },
      usage: { inputTokens: 100, outputTokens: 20 },
    });
    await meter.record({
      source: "copy_verifier",
      identity: { provider: "deepseek", model: "deepseek-flash" },
      usage: { inputTokens: 200, outputTokens: 30 },
    });
    await meter.flush();
    const rows = await db.select().from(agentRunUsage).where(eq(agentRunUsage.runId, runId));
    expect(rows.map((row) => row.source).sort()).toEqual(["copy_verifier", "output_review"]);
  });
});
