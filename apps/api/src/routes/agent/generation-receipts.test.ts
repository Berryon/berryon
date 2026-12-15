import { InMemoryStore } from "@mastra/core/storage";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { asc, eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { db } from "../../db";
import {
  agentEvents,
  agentRuns,
  agentSteps,
  balanceLedger,
  generationTasks,
} from "../../db/schema";
import {
  finalizeGenerationTaskFailure,
  finalizeGenerationTaskSuccess,
} from "../../lib/generation-task-finalization";
import { retryGenerationTasks } from "../../lib/generation-task-service";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import { createAgentSteeringController } from "./agent-steering-controller";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { loadAgentMessagePage } from "./message-history";
import { classifyStep } from "./output-review.test-support";
import { buildAgentTools } from "./tools";

vi.mock("../../lib/generation-runtime-dispatch", () => ({ dispatchGenerationTask: vi.fn() }));

it.each(["succeeded", "failed"] as const)(
  "keeps one receipt across replay and async settlement (%s)",
  async (outcome) => {
    const { id: userId } = await createTestUser({ balanceMicroUsd: 10_000_000 });
    const { id: projectId } = await createTestProject(userId);
    const message = "Generate an apple product photo.";
    const { runId, userMessageId } = await startAgentRun({
      userId,
      projectId,
      model: "fixture",
      selectedSkillId: null,
      userMessage: { text: message, content: [{ type: "text", content: message }] },
    });
    classifyStep.mockRejectedValueOnce(new Error("Missing output review"));
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => ({
        stream: new ReadableStream({
          start(controller) {
            const parts = [
              { type: "stream-start", warnings: [] as never[] },
              { type: "text-start", id: "message" },
              { type: "text-delta", id: "message", delta: "Unverified result." },
              { type: "text-end", id: "message" },
              { type: "tool-input-start", id: "apple", toolName: "generate_image" },
              {
                type: "tool-input-delta",
                id: "apple",
                delta: JSON.stringify({
                  prompt: "Apple studio photo",
                  artifactIntent: "apple",
                  numberOfImages: 1,
                }),
              },
              { type: "tool-input-end", id: "apple" },
              {
                type: "finish",
                finishReason: "tool-calls",
                usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
              },
            ] as const;
            for (const part of parts) controller.enqueue(part);
            controller.close();
          },
        }),
      }),
    });
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => {});
    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      model: model as unknown as MastraAgentLanguageModel,
      identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
      request: {
        system: [],
        initialMessages: [{ role: "user", content: message }],
        tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
          (t) => t.name === "generate_image",
        ),
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
      },
      runId,
      userMessageId,
      projectId,
      userId,
      userMessage: message,
      steering: createAgentSteeringController({ runId, projectId, userId }),
      questions: { storage: new InMemoryStore(), onSuspend: vi.fn() },
      aiService: createMockServices().aiService,
    });
    expect(model.doStreamCalls).toHaveLength(1);
    expect(classifyStep).toHaveBeenCalledTimes(1);
    const tasks = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.projectId, projectId));
    expect(tasks).toHaveLength(1);
    const [task] = tasks;
    expect(task.reservedMicroUsd).toBeGreaterThan(0);
    const events = writeSSE.mock.calls.map(([e]) => e);
    expect(events.at(-1)?.event).toBe("done");
    expect(JSON.parse(events.at(-1)!.data)).toMatchObject({ status: "completed" });
    expect(JSON.stringify(events)).not.toContain("Unverified result");
    expect(events.filter((e) => e.event === "action").map((e) => JSON.parse(e.data))).toEqual([
      expect.objectContaining({ _type: "generation_task_submitted", taskId: task.id }),
    ]);
    await db
      .update(generationTasks)
      .set({ status: "running", attemptCount: 1 })
      .where(eq(generationTasks.id, task.id));
    const claimed = { ...task, status: "running" as const, attemptCount: 1 };
    if (outcome === "succeeded")
      await finalizeGenerationTaskSuccess(claimed, {
        durationMs: 100,
        images: [
          {
            r2Key: "projects/test/apple.png",
            r2Url: "https://img.berryon.ai/projects/test/apple.png",
            width: 1024,
            height: 1024,
            mimeType: "image/png",
            fileSize: 123,
          },
        ],
      });
    else
      await finalizeGenerationTaskFailure(claimed, {
        durationMs: 100,
        errorCode: "PROVIDER_CONTENT_POLICY",
        errorMessage: "provider refusal",
      });
    const [settled] = await db
      .select()
      .from(generationTasks)
      .where(eq(generationTasks.id, task.id));
    expect(settled.status).toBe(outcome);
    expect(settled.reservationStatus).toBe(outcome === "succeeded" ? "consumed" : "refunded");
    expect(settled.results?.length ?? 0).toBe(outcome === "succeeded" ? 1 : 0);
    const ledger = (
      await db
        .select()
        .from(balanceLedger)
        .where(eq(balanceLedger.userId, userId))
        .orderBy(asc(balanceLedger.createdAt))
    ).filter((row) => row.metadata?.taskId === task.id);
    expect(ledger.map((row) => row.amountMicroUsd)).toEqual(
      outcome === "succeeded"
        ? [-task.reservedMicroUsd]
        : [-task.reservedMicroUsd, task.reservedMicroUsd],
    );
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
    expect(run.status).toBe("completed");
    const history = await loadAgentMessagePage(projectId, { direction: "older" });
    const assistant = history.messages.find((m) => m.role === "assistant")!;
    expect(assistant.content).toContainEqual(
      expect.objectContaining({ type: "generation_task", taskId: task.id }),
    );
    const notice = "Generation submitted. Check the canvas for progress.";
    expect(assistant.content.filter((s) => s.type === "text")).toEqual([
      { type: "text", content: notice },
    ]);
    const rows = await db
      .select()
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId))
      .orderBy(asc(agentEvents.sequence));
    expect(rows.filter((row) => row.type === "tool_status").map((row) => row.payload)).toEqual([
      expect.objectContaining({ taskId: task.id, status: "pending" }),
      expect.objectContaining({ taskId: task.id, taskStatus: outcome }),
    ]);
    expect(
      rows
        .filter(
          (row) =>
            row.type === "text_segment" &&
            "role" in row.payload &&
            row.payload.role === "assistant",
        )
        .map((row) => row.payload),
    ).toEqual([{ role: "assistant", text: notice }]);
    expect(
      events
        .filter((e) => e.event === "message_delta")
        .map((e) => JSON.parse(e.data).text)
        .join(""),
    ).toBe(notice);
    const [step] = await db.select().from(agentSteps).where(eq(agentSteps.runId, runId));
    expect(step.responseContent).toMatchObject({
      discarded: true,
      messageTexts: [notice],
      processorCorrections: ["OUTPUT_REVIEW_UNAVAILABLE"],
    });

    if (outcome === "failed") {
      // An explicit retry rebinds the live card, never the historical submission event.
      let parentId = task.id;
      for (let attempt = 0; attempt < 3; attempt++) {
        const command = {
          userId,
          taskIds: [parentId],
          retryRequestId: crypto.randomUUID(),
          aiService: createMockServices().aiService,
        };
        const [retry] = await retryGenerationTasks(command);
        expect((await retryGenerationTasks(command))[0].id).toBe(retry.id);
        const latest = await loadAgentMessagePage(projectId, { direction: "older" });
        const content = latest.messages.find((m) => m.role === "assistant")!.content;
        expect(content.filter((s) => s.type === "generation_task").map((s) => s.taskId)).toEqual([
          retry.id,
        ]);
        expect(content).toContainEqual(
          expect.objectContaining({
            type: "action",
            action: expect.objectContaining({ taskId: task.id }),
          }),
        );
        await db
          .update(generationTasks)
          .set({ status: "running", attemptCount: 1 })
          .where(eq(generationTasks.id, retry.id));
        await finalizeGenerationTaskFailure(
          { ...retry, attemptCount: 1 },
          {
            durationMs: 10,
            errorCode: "PROVIDER_CONTENT_POLICY",
            errorMessage: "provider refusal",
          },
        );
        parentId = retry.id;
      }
      const attempts = await db
        .select()
        .from(generationTasks)
        .where(eq(generationTasks.projectId, projectId));
      expect(attempts).toHaveLength(4);
      expect(attempts.every((t) => t.reservationStatus === "refunded")).toBe(true);
      const entries = await db.select().from(balanceLedger).where(eq(balanceLedger.userId, userId));
      expect(
        entries.filter((e) => e.metadata?.taskId).reduce((sum, e) => sum + e.amountMicroUsd, 0),
      ).toBe(0);
    }
  },
);
