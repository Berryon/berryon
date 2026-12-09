import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../db";
import { agentEvents, generationTasks } from "../db/schema";
import { startAgentRun } from "../routes/agent/agent-run-persistence";
import { createTestProject, createTestUser } from "../test/setup";
import { reconcileAgentGenerationTaskOutcomeTx } from "./agent-generation-task-outcome";

describe("agent generation task outcome reconciliation", () => {
  it("serializes crossing task and Agent-event transactions so neither side misses the outcome", async () => {
    const db = getDb();
    const account = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const project = await createTestProject(account.id);
    const { runId } = await startAgentRun({
      projectId: project.id,
      userId: account.id,
      model: "test-model",
      selectedSkillId: null,
      userMessage: { text: "Generate", content: [{ type: "text", content: "Generate" }] },
    });
    const taskId = randomUUID();
    const toolCallId = "toolu_crossing_transactions";
    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      source: "agent",
      status: "running",
      requestPayload: {
        operation: "generate",
        metadata: { agent: { runId, toolCallId, toolName: "generate_image" } },
        payload: {
          projectId: project.id,
          prompt: "A crossing transaction",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "nano-banana-2",
    });

    let signalWorkerReconciled: (() => void) | undefined;
    const workerReconciled = new Promise<void>((resolve) => {
      signalWorkerReconciled = resolve;
    });
    let releaseWorker: (() => void) | undefined;
    const workerMayCommit = new Promise<void>((resolve) => {
      releaseWorker = resolve;
    });
    const workerTransaction = db.transaction(async (tx) => {
      await tx
        .update(generationTasks)
        .set({ status: "succeeded", finishedAt: new Date() })
        .where(eq(generationTasks.id, taskId));
      const result = await reconcileAgentGenerationTaskOutcomeTx(tx, taskId);
      signalWorkerReconciled?.();
      await workerMayCommit;
      return result;
    });
    await workerReconciled;

    let signalOriginInserted: (() => void) | undefined;
    const originInserted = new Promise<void>((resolve) => {
      signalOriginInserted = resolve;
    });
    let agentSettled = false;
    const agentTransaction = db
      .transaction(async (tx) => {
        await tx.insert(agentEvents).values({
          runId,
          projectId: project.id,
          userId: account.id,
          type: "tool_status",
          payload: {
            toolCallId,
            toolName: "generate_image",
            status: "pending",
            taskId,
          },
        });
        signalOriginInserted?.();
        return reconcileAgentGenerationTaskOutcomeTx(tx, taskId);
      })
      .finally(() => {
        agentSettled = true;
      });
    await originInserted;
    await new Promise((resolve) => setTimeout(resolve, 25));
    const settledBeforeWorkerCommit = agentSettled;
    releaseWorker?.();
    expect(settledBeforeWorkerCommit).toBe(false);
    await expect(workerTransaction).resolves.toBe("origin_event_pending");
    await expect(agentTransaction).resolves.toBe("inserted");

    const events = await db
      .select({ payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    expect(
      events.filter(
        (event) => "taskStatus" in event.payload && event.payload.taskStatus === "succeeded",
      ),
    ).toHaveLength(1);
  });

  it("reconciles the terminal outcome after a fast worker beats Agent event persistence", async () => {
    const db = getDb();
    const account = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const project = await createTestProject(account.id);
    const { runId } = await startAgentRun({
      projectId: project.id,
      userId: account.id,
      model: "test-model",
      selectedSkillId: null,
      userMessage: {
        text: "Generate an image",
        content: [{ type: "text", content: "Generate an image" }],
      },
    });
    const taskId = randomUUID();
    const toolCallId = "toolu_fast_worker";

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      source: "agent",
      status: "succeeded",
      requestPayload: {
        operation: "generate",
        metadata: {
          agent: { runId, toolCallId, toolName: "generate_image" },
        },
        payload: {
          projectId: project.id,
          prompt: "A quiet editorial image",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      finishedAt: new Date(),
    });

    await expect(
      db.transaction((tx) => reconcileAgentGenerationTaskOutcomeTx(tx, taskId)),
    ).resolves.toBe("origin_event_pending");

    await db.insert(agentEvents).values({
      runId,
      projectId: project.id,
      userId: account.id,
      type: "tool_status",
      payload: {
        toolCallId,
        toolName: "generate_image",
        status: "pending",
        taskId,
        costsCredits: true,
      },
    });

    await expect(
      db.transaction((tx) => reconcileAgentGenerationTaskOutcomeTx(tx, taskId)),
    ).resolves.toBe("inserted");
    await expect(
      db.transaction((tx) => reconcileAgentGenerationTaskOutcomeTx(tx, taskId)),
    ).resolves.toBe("already_recorded");

    const events = await db
      .select({ id: agentEvents.id, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    const terminalEvents = events.filter((event) => {
      const payload = event.payload;
      return (
        "taskId" in payload &&
        payload.taskId === taskId &&
        "taskStatus" in payload &&
        payload.taskStatus === "succeeded"
      );
    });
    expect(terminalEvents).toHaveLength(1);
    expect(terminalEvents[0]?.payload).toMatchObject({
      toolCallId,
      toolName: "generate_image",
      status: "success",
      taskId,
      taskStatus: "succeeded",
    });
  });

  it("records failed Agent tasks with their error code and no diagnostic text", async () => {
    const db = getDb();
    const account = await createTestUser({ balanceMicroUsd: 1_000_000 });
    const project = await createTestProject(account.id);
    const { runId } = await startAgentRun({
      projectId: project.id,
      userId: account.id,
      model: "test-model",
      selectedSkillId: null,
      userMessage: { text: "Try", content: [{ type: "text", content: "Try" }] },
    });
    const taskId = randomUUID();
    const toolCallId = "toolu_failure";

    await db.insert(generationTasks).values({
      id: taskId,
      projectId: project.id,
      userId: account.id,
      type: "image_generate",
      source: "agent",
      status: "failed",
      requestPayload: {
        operation: "generate",
        metadata: { agent: { runId, toolCallId, toolName: "generate_image" } },
        payload: {
          projectId: project.id,
          prompt: "A failed image",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
      provider: "fal",
      providerModel: "nano-banana-2",
      errorCode: "PROVIDER_EXECUTION_FAILED",
      errorMessage: "fetch failed after retries",
      finishedAt: new Date(),
    });
    await db.insert(agentEvents).values({
      runId,
      projectId: project.id,
      userId: account.id,
      type: "tool_status",
      payload: { toolCallId, toolName: "generate_image", status: "pending", taskId },
    });

    await expect(
      db.transaction((tx) => reconcileAgentGenerationTaskOutcomeTx(tx, taskId)),
    ).resolves.toBe("inserted");

    const events = await db
      .select({ payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId));
    const outcome = events.map((event) => event.payload).find((payload) => "taskStatus" in payload);
    expect(outcome).toMatchObject({
      status: "error",
      taskId,
      taskStatus: "failed",
      errorCode: "PROVIDER_EXECUTION_FAILED",
    });
    // Agent events reach the chat and model context; the diagnostic text stays server-side.
    expect(JSON.stringify(outcome)).not.toContain("fetch failed after retries");
  });
});
