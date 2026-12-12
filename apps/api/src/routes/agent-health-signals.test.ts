import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { generationTasks } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import {
  seedAgentEvent,
  seedAgentMessage,
  seedAgentRun,
  seedAgentStep,
  seedConversationOwner,
} from "./admin-agent-conversations.test-helpers";
import { detectHealthSignals } from "./agent-health-signals";

async function setup() {
  const { owner, project } = await seedConversationOwner({
    name: "Agent health",
    email: "health@example.com",
    projectName: "Signals",
  });
  return { projectId: project.id, userId: owner.id };
}

describe("detectHealthSignals", () => {
  it("keeps terminal outcomes observable without steps and specializes known error codes", async () => {
    const scope = await setup();
    const runs = [];
    for (const status of ["failed", "failed", "blocked", "cancelled", "limit_reached"] as const) {
      runs.push(await seedAgentRun({ ...scope, status }));
    }
    await seedAgentEvent({
      ...scope,
      runId: runs[0].id,
      type: "error",
      payload: { message: "PRIVATE", code: "AGENT_RUNTIME_TIMEOUT" },
    });
    await seedAgentEvent({
      ...scope,
      runId: runs[1].id,
      type: "error",
      payload: { message: "PRIVATE", code: "PRIVATE_UPPERCASE" },
    });
    await seedAgentEvent({
      ...scope,
      runId: runs[4].id,
      type: "error",
      payload: { message: "PRIVATE", code: "AGENT_MAX_TURNS" },
    });
    const hits = await detectHealthSignals(
      getDb(),
      runs.map((run) => run.id),
    );
    expect(runs.map((run) => hits.find((hit) => hit.runId === run.id)?.fingerprint)).toEqual([
      "failure:run:none:AGENT_RUNTIME_TIMEOUT",
      "failure:run:none:none",
      "blocked:run:none:none",
      "cancelled:run:none:none",
      "limit:run:none:AGENT_MAX_TURNS",
    ]);
    expect(hits).toHaveLength(5);
    expect(JSON.stringify(hits)).not.toContain("PRIVATE");
  });

  it("uses only flagged model steps, preserves the slowest TTFC and coalesces correction markers", async () => {
    const scope = await setup();
    const { id: runId } = await seedAgentRun(scope);
    const reason = "REQUIRED_TOOL_MISSING";
    const steps = [
      {
        anomalies: ["SLOW_TTFC"],
        timing: { firstChunkMs: 7200.6, totalMs: 30000 },
        discarded: true,
        protocolViolation: reason,
      },
      {
        anomalies: ["PROCESSOR_RETRY", "SLOW_TTFC"],
        timing: { firstChunkMs: 5300 },
        discarded: true,
        processorCorrections: [reason, "PRIVATE"],
      },
      { timing: { firstChunkMs: 50000 }, rawText: "PRIVATE" },
      { anomalies: ["EMPTY_RESPONSE", "SLOW_TTFC"], timing: { firstChunkMs: "PRIVATE" } },
      { discarded: true },
      { processorCorrections: ["ASK_USER_INCOMPLETE"] },
    ];
    for (const [turnIndex, responseContent] of steps.entries()) {
      await seedAgentStep({ runId, turnIndex, responseContent });
    }
    const hits = await detectHealthSignals(getDb(), [runId, runId]);
    expect(hits.map((hit) => [hit.fingerprint, hit.firstChunkMs])).toEqual([
      ["slow:model:none:SLOW_TTFC", 7201],
      ["retry:model:none:REQUIRED_TOOL_MISSING", null],
      ["empty:model:none:EMPTY_RESPONSE", null],
      ["retry:model:none:none", null],
      ["retry:model:none:ASK_USER_INCOMPLETE", null],
    ]);
    expect(JSON.stringify(hits)).not.toContain("PRIVATE");
  });

  it("separates balance from blocking and groups tool faults by trusted names and codes", async () => {
    const scope = await setup();
    const { id: runId } = await seedAgentRun({ ...scope, status: "blocked" });
    for (const [toolName, errorCode] of [
      ["generate_image", "INSUFFICIENT_BALANCE"],
      ["generate_video", "INSUFFICIENT_BALANCE"],
      ["generate_image", "MODEL_REFERENCE_NOT_FOUND"],
      ["generate_image", "MODEL_REFERENCE_NOT_FOUND"],
      ["PRIVATE", "PRIVATE_CODE"],
    ]) {
      await seedAgentEvent({
        ...scope,
        runId,
        type: "tool_status",
        payload: { status: "error", toolName, errorCode, error: "PRIVATE" },
      });
    }
    const hits = await detectHealthSignals(getDb(), [runId]);
    expect(hits.map((hit) => hit.fingerprint)).toEqual([
      "balance:run:none:INSUFFICIENT_BALANCE",
      "tool:tool:generate_image:MODEL_REFERENCE_NOT_FOUND",
      "tool:tool:none:none",
    ]);
    expect(JSON.stringify(hits)).not.toContain("PRIVATE");
  });

  it("attributes only failed Agent tasks from this owner and project, including legacy event links", async () => {
    const scope = await setup();
    const { id: runId } = await seedAgentRun(scope);
    const other = await createTestUser();
    const elsewhere = await createTestProject(scope.userId);
    const taskId = randomUUID();
    const legacyId = randomUUID();
    const task = {
      ...scope,
      type: "image_generate" as const,
      status: "failed" as const,
      source: "agent",
      provider: "PRIVATE",
      providerModel: "PRIVATE",
      errorMessage: "PRIVATE",
      requestPayload: {
        metadata: { agent: { runId, toolName: "generate_image", toolCallId: "call" } },
      },
      errorCode: "PROVIDER_CONTENT_POLICY",
    };
    await getDb()
      .insert(generationTasks)
      .values([
        { ...task, id: taskId },
        { ...task, id: legacyId, requestPayload: {}, errorCode: "PRIVATE_CODE" },
        { ...task, source: "ui", errorCode: "TIMEOUT" },
        { ...task, projectId: elsewhere.id, errorCode: "BAD_REQUEST" },
        { ...task, userId: other.id, errorCode: "RATE_LIMITED" },
        { ...task, status: "cancelled", errorCode: "NOT_FOUND" },
      ]);
    for (const payload of [
      { status: "error", taskId, taskStatus: "failed", errorCode: task.errorCode },
      { status: "pending", taskId: legacyId },
      { status: "error", taskId: randomUUID(), taskStatus: "cancelled" },
    ]) {
      await seedAgentEvent({
        ...scope,
        runId,
        type: "tool_status",
        payload: { toolName: "generate_image", ...payload },
      });
    }
    const hits = await detectHealthSignals(getDb(), [runId]);
    expect(hits.map((hit) => hit.fingerprint).sort()).toEqual([
      "generation:task:generate_image:PROVIDER_CONTENT_POLICY",
      "generation:task:generate_image:none",
    ]);
    expect(JSON.stringify(hits)).not.toContain("PRIVATE");
  });

  it("flags only later identical nonblank submissions, looking outside the batch for 3 minutes", async () => {
    const scope = await setup();
    const other = await createTestUser();
    const elsewhere = await createTestProject(scope.userId);
    async function submit(seconds: number, text: string, ids = scope) {
      const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));
      const message = await seedAgentMessage({
        ...ids,
        role: "user",
        createdAt,
        content: [{ type: "text", content: text }],
      });
      const run = await seedAgentRun({ ...ids, userMessageId: message.id, createdAt });
      return run.id;
    }
    const first = await submit(0, "PRIVATE");
    const repeat = await submit(180, "PRIVATE");
    const misses = [
      await submit(181, "private"),
      await submit(181, "PRIVATE", { ...scope, userId: other.id }),
      await submit(181, "PRIVATE", { ...scope, projectId: elsewhere.id }),
      await submit(361, "PRIVATE"),
      await submit(362, "  "),
      await submit(363, "  "),
    ];
    expect(await detectHealthSignals(getDb(), [repeat, ...misses])).toEqual([
      {
        runId: repeat,
        signal: "repeat",
        fingerprint: "repeat:run:none:none",
        code: null,
        firstChunkMs: null,
      },
    ]);
    expect(await detectHealthSignals(getDb(), [first])).toEqual([]);
  });

  it("does not infer empty or missing delivery from normal questions, prose or absent receipts", async () => {
    const scope = await setup();
    const { id } = await seedAgentRun({ ...scope, status: "awaiting_input" });
    const completed = await seedAgentRun(scope);
    await seedAgentStep({ runId: id, turnIndex: 0, responseContent: { messageTexts: [] } });
    await seedAgentEvent({
      ...scope,
      runId: completed.id,
      type: "text_segment",
      payload: { role: "assistant", text: "Insufficient balance. EMPTY_RESPONSE." },
    });
    expect(await detectHealthSignals(getDb(), [id, completed.id])).toEqual([]);
    expect(await detectHealthSignals(getDb(), [])).toEqual([]);
  });
});
