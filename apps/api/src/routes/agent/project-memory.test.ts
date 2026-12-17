import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentMessages, agentRuns, agentRunUsage, balanceLedger } from "../../db/schema";
import { AgentRunUsageMeter } from "../../lib/agent-model/usage-meter";
import { settleAgentRunCharge } from "../../lib/agent-run-billing";
import { ProjectAgentMemoryRepository } from "../../lib/project-agent-memory-repository";
import { createTestProject, createTestUser } from "../../test/setup";
import { compactMemoryAfterRun, prepareProjectMemory } from "./project-memory";

const valid = { summary: "Keep the palette.", decisions: [], constraints: [], openLoops: [] };

beforeEach(() => {
  vi.stubEnv("SELF_HOST_MODE", "false");
  return () => vi.unstubAllEnvs();
});

async function fixture() {
  const { id: userId } = await createTestUser({ balanceMicroUsd: 1_000_000 });
  const { id: projectId } = await createTestProject(userId);
  const messages = await db
    .insert(agentMessages)
    .values(
      Array.from({ length: 20 }, (_, i) => ({
        projectId,
        userId,
        role: i % 2 ? "assistant" : "user",
        createdAt: new Date(1000 + i),
        content: [{ type: "text" as const, content: `Message ${i}` }],
      })),
    )
    .returning();
  const repository = new ProjectAgentMemoryRepository();
  async function run(
    status: "completed" | "cancelled" | "failed" | "blocked" | "awaiting_input",
    value: unknown,
  ) {
    const [row] = await db
      .insert(agentRuns)
      .values({ userId, projectId, status, billingStatus: "pending" })
      .returning();
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [
          {
            type: "tool-call",
            toolCallId: "m",
            toolName: "update_project_memory",
            input: JSON.stringify(value),
          },
        ],
        finishReason: { unified: "tool-calls", raw: "tool_calls" },
        warnings: [],
        usage: {
          inputTokens: { total: 1200, noCache: 200, cacheRead: 1000, cacheWrite: undefined },
          outputTokens: { total: 80, text: 80, reasoning: 0 },
        },
      }),
    });
    const compact = () =>
      compactMemoryAfterRun({
        runId: row.id,
        mastraModel: {
          model,
          identity: {
            provider: "deepseek",
            protocol: "openai-chat-completions",
            model: "deepseek-flash",
          },
        },
      });
    return { runId: row.id, compact, model, settle: () => settleAgentRunCharge(row.id) };
  }
  return {
    run,
    userId,
    projectId,
    read: () => repository.read(projectId),
    messages,
    usage: () =>
      db
        .select()
        .from(agentRunUsage)
        .innerJoin(agentRuns, eq(agentRuns.id, agentRunUsage.runId))
        .where(eq(agentRuns.projectId, projectId)),
    ledger: () => db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId)),
  };
}

it("does not charge a malformed batch or retry it on cancellation, then bills one successful save", async () => {
  const f = await fixture();
  const first = await f.run("completed", "invalid memory");
  await first.compact();
  expect(await f.read()).toBeNull();
  expect(await first.settle()).toMatchObject({ chargedMicroUsd: 0 });
  const stopped = await f.run("cancelled", valid);
  await stopped.compact();
  expect(stopped.model.doGenerateCalls).toHaveLength(0);
  expect(await stopped.settle()).toMatchObject({ chargedMicroUsd: 0 });
  expect(await f.ledger()).toHaveLength(0);
  const next = await f.run("completed", valid);
  await next.compact();
  expect(next.model.doGenerateCalls[0].prompt).toEqual(first.model.doGenerateCalls[0].prompt);
  expect(await f.read()).toMatchObject({ revision: 1, updatedThroughMessageId: f.messages[7].id });
  expect((await next.settle())?.chargedMicroUsd).toBeGreaterThan(0);
  expect(await next.settle()).toBeNull();
  expect((await f.usage())[0].agent_run_usage.usage).toMatchObject({
    inputTokens: 1200,
    cacheReadInputTokens: 1000,
    cacheMissInputTokens: 200,
    outputTokens: 80,
  });
  expect(await f.usage()).toHaveLength(1);
  expect(await f.ledger()).toHaveLength(1);
});

it.each(["cancelled", "failed", "blocked", "awaiting_input"] as const)(
  "skips background work for %s",
  async (status) => {
    const f = await fixture();
    const run = await f.run(status, valid);
    await run.compact();
    expect(run.model.doGenerateCalls).toHaveLength(0);
    expect(await f.read()).toBeNull();
  },
);

it("skips a second background call while the first save is pending", async () => {
  const f = await fixture();
  const a = await f.run("completed", valid);
  const b = await f.run("completed", valid);
  const upsert = ProjectAgentMemoryRepository.prototype.upsert;
  const gate = vi
    .spyOn(ProjectAgentMemoryRepository.prototype, "upsert")
    .mockImplementationOnce(async function (this: ProjectAgentMemoryRepository, input) {
      await b.compact();
      return upsert.call(this, input);
    });
  try {
    await a.compact();
  } finally {
    gate.mockRestore();
  }
  expect(b.model.doGenerateCalls).toHaveLength(0);
  await a.settle();
  await b.settle();
  expect(await f.read()).toMatchObject({ revision: 1 });
  expect(await f.usage()).toHaveLength(1);
  expect(await f.ledger()).toHaveLength(1);
});

it.each(["conflict", "write failure", "invalid", "saved"])(
  "meters buffered legacy usage only on save (%s)",
  async (scenario) => {
    const f = await fixture();
    const meter = new AgentRunUsageMeter();
    const repo = new ProjectAgentMemoryRepository();
    if (scenario === "conflict") vi.spyOn(repo, "upsert").mockResolvedValueOnce(null);
    if (scenario === "write failure")
      vi.spyOn(repo, "upsert").mockRejectedValueOnce(new Error("write failed"));
    const result = await prepareProjectMemory({
      projectId: f.projectId,
      userId: f.userId,
      usageMeter: meter,
      repository: repo,
      adapter: {
        identity: { provider: "deepseek", model: "deepseek-flash", protocol: "test" },
        createSession: () => ({
          streamTurn: () => ({
            async *[Symbol.asyncIterator]() {
              yield { type: "text_delta" as const, text: "" };
            },
            final: async () => ({
              toolCalls: [
                {
                  toolCallId: "m",
                  name: "update_project_memory",
                  input: scenario === "invalid" ? "invalid" : valid,
                },
              ],
              usage: { inputTokens: 1000, outputTokens: 200 },
              requestHash: "x",
              timing: { firstChunkMs: 1, totalMs: 2 },
              finishReason: "tool_calls",
            }),
          }),
        }),
      },
    });
    const run = await f.run("completed", valid);
    expect(await f.usage()).toHaveLength(0);
    await meter.bindRun(run.runId);
    await run.settle();
    expect(result.telemetry.compactionSucceeded).toBe(scenario === "saved");
    expect(await f.usage()).toHaveLength(scenario === "saved" ? 1 : 0);
    expect(await f.ledger()).toHaveLength(scenario === "saved" ? 1 : 0);
  },
);
