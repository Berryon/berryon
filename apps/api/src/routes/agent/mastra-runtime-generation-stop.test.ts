import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { publicMediaAssets } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "../../db/schema";
import type { AgentModelSessionRequest } from "../../lib/agent-model/types";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { createMockServices } from "../../test/mocks";
import { createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import * as persistence from "./agent-runtime-persistence";
import * as counts from "./deliverables/image-output-count";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import {
  buildInsufficientBalanceMessage,
  submittedGenerationNotice,
  type ToolRecord,
} from "./mastra-runtime-result";
import { loadAgentMessagePage } from "./message-history";
import { classifyStep } from "./output-review.test-support";
import { handleGenerateImage, handleGenerateVideo } from "./tool-handlers";
import { buildAgentTools } from "./tools";

const postcardUrl = publicMediaAssets["/background-remover/portrait-original.webp"]!.url;
const mockSubmitGenerationTask = vi.fn().mockResolvedValue({
  id: "task-agent-v2-image",
  status: "queued",
});

vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: (...args: unknown[]) => mockSubmitGenerationTask(...args),
}));

it("only acknowledges complete, distinct and matching server receipts across media", () => {
  const calls = [
    { id: "a", name: "generate_image", args: {} },
    { id: "b", name: "generate_video", args: {} },
  ];
  const records: ToolRecord[] = calls.map(({ id, name }) => ({
    tool: { toolUseId: id, name, input: {} },
    status: {
      toolCallId: id,
      toolName: name,
      status: "pending",
      taskId: id,
      generationTask: {
        taskId: id,
        mediaType: name === "generate_image" ? "image" : "video",
        status: "queued",
      },
    },
    resultText: "",
  }));
  const notice = () => submittedGenerationNotice(calls, records, "继续制作");
  expect(notice()).toBe("生成任务已提交，请在画布上查看进度。");
  expect(submittedGenerationNotice(calls, records.slice(1), "continue")).toBeUndefined();
  const second = records[1].status;
  const task = second.generationTask!;
  second.generationTask = { ...task, mediaType: "image" };
  expect(notice()).toBeUndefined();
  second.generationTask = { ...task, status: "failed" };
  expect(notice()).toBeUndefined();
  second.generationTask = { ...task, taskId: "a" };
  second.taskId = "a";
  expect(notice()).toBeUndefined();
});

describe("Mastra asynchronous generation boundary", () => {
  let projectId = "";

  beforeEach(async () => {
    mockSubmitGenerationTask.mockClear();
    const user = await createTestUser({
      id: "agent-v2-generation-user",
      balanceMicroUsd: 10_000_000,
    });
    projectId = (await createTestProject(user.id)).id;
  });

  it.each(["generate_image", "generate_video"])(
    "keeps the %s receipt if SSE fails after commit",
    async (name) => {
      const handler = name === "generate_image" ? handleGenerateImage : handleGenerateVideo;
      const writeSSE = vi.fn(async (event: { event: string; data: string }) => {
        if (event.event === "action") throw new Error("Connection closed");
      });
      const result = await handler(
        { name, toolUseId: "call", input: { prompt: "Product photo", artifactIntent: "product" } },
        { writeSSE },
        {
          userId: "agent-v2-generation-user",
          projectId,
          runId: crypto.randomUUID(),
          aiService: createMockServices().aiService,
          toolResultTexts: [],
        },
      );
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        status: "pending",
        taskId: "task-agent-v2-image",
        generationTask: { taskId: "task-agent-v2-image" },
      });
    },
  );

  it("stops the portable runtime before siblings, another model step or pre-tool promises", async () => {
    const userId = "agent-v2-generation-user";
    const userMessage = "Generate a product image.";
    const { runId } = await startAgentRun({
      userId,
      projectId,
      model: "fixture",
      selectedSkillId: null,
      userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
    });
    mockSubmitGenerationTask.mockRejectedValueOnce(
      new GenerationTaskSubmissionError("Not allowed", 403, "GENERATION_CONTENT_BLOCKED"),
    );
    const writeSSE = vi.fn(async (_event: { event: string; data: string }) => {});
    let calls = 0;
    await runAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE },
      adapter: {
        identity: { provider: "test", protocol: "test", model: "fixture" },
        createSession: () => ({
          streamTurn: () => ({
            final: async () => ({
              finishReason: "tool_calls",
              usage: null,
              requestHash: "a".repeat(64),
              timing: { firstChunkMs: 1, totalMs: 2 },
              toolCalls: ["first", "second"].map((toolCallId) => ({
                toolCallId,
                name: "generate_image",
                input: { prompt: `A product photo ${toolCallId}`, artifactIntent: toolCallId },
              })),
            }),
            async *[Symbol.asyncIterator]() {
              calls++;
              yield { type: "text_delta" as const, text: "<message>Unverified promise.</message>" };
            },
          }),
        }),
      },
      request: {
        system: [],
        initialMessages: [{ role: "user", content: userMessage }],
        tools: (await buildAgentTools()).filter((t) => t.name === "generate_image"),
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
      },
      runId,
      projectId,
      userId,
      userMessage,
      aiService: createMockServices().aiService,
    });
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
    expect(calls).toBe(1);
    expect(JSON.stringify(writeSSE.mock.calls)).not.toContain("Unverified promise");
    expect(JSON.stringify(writeSSE.mock.calls)).toContain("content policy");
  });

  it.each(["next step", "same batch", "review unavailable", "partial batch"])(
    "stops generation after a policy rejection (%s)",
    async (scenario) => {
      const userId = "agent-v2-generation-user";
      const userMessage = "Generate a product image.";
      const { runId, userMessageId } = await startAgentRun({
        userId,
        projectId,
        model: "fixture",
        selectedSkillId: null,
        userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
      });
      const partial = scenario === "partial batch";
      if (partial)
        mockSubmitGenerationTask.mockResolvedValueOnce({ id: "first", status: "queued" });
      mockSubmitGenerationTask.mockRejectedValueOnce(
        new GenerationTaskSubmissionError("Not allowed", 403, "GENERATION_CONTENT_BLOCKED"),
      );
      const outage = scenario === "review unavailable";
      if (outage) classifyStep.mockRejectedValueOnce(new Error("Missing output review"));
      const call = (id: string): [string, string, object] => [
        id,
        "generate_image",
        { prompt: `Product photo ${id}`, artifactIntent: id },
      ];
      let step = 0;
      const model = new MastraLanguageModelV2Mock({
        doStream: async () => ({
          stream: toolBatch(
            ++step === 1
              ? [
                  ...(partial ? [call("first")] : []),
                  call("refused"),
                  ...(scenario === "same batch" || partial ? [call("sibling")] : []),
                ]
              : [call("reworded")],
            "This is already finished.",
          ),
        }),
      });
      const writeSSE = vi.fn(async (_event: { event: string; data: string }) => {});
      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        model: model as unknown as MastraAgentLanguageModel,
        identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
        request: {
          system: [],
          initialMessages: [{ role: "user", content: userMessage }],
          tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
            (t) => t.name === "generate_image",
          ),
          requiredToolName: "generate_image",
          maxOutputTokens: 8192,
          disableParallelToolCalls: false,
        },
        runId,
        userMessageId,
        projectId,
        userId,
        userMessage,
        aiService: createMockServices().aiService,
      });
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(partial ? 2 : 1);
      expect(step).toBe(1);
      const history = await loadAgentMessagePage(projectId, { direction: "older" });
      const assistant = history.messages.find((m) => m.role === "assistant")!;
      expect(
        assistant.content.filter((s) => s.type === "generation_task").map((s) => s.taskId),
      ).toEqual(partial ? ["first"] : []);
      expect(assistant.content).toContainEqual(
        expect.objectContaining({
          type: "action",
          action: expect.objectContaining({ errorCode: "GENERATION_CONTENT_BLOCKED" }),
        }),
      );
      const events = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));
      expect(events.some((e) => e.type === "error")).toBe(false);
      expect(JSON.stringify([events, assistant, writeSSE.mock.calls])).not.toContain(
        "already finished",
      );
      expect(assistant.content.filter((s) => s.type === "text")).toEqual([
        { type: "text", content: expect.stringContaining("content policy") },
      ]);
    },
  );

  it.each(["outage", "prior correction", "incorrect count", "exhausted count", "mixed mutation"])(
    "checks the entire batch before acknowledging generation on a review outage (%s)",
    async (scenario) => {
      const userId = "agent-v2-generation-user";
      const userMessage = "Read the canvas and generate an apple image.";
      const { runId } = await startAgentRun({
        userId,
        projectId,
        model: "fixture",
        selectedSkillId: null,
        userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
      });
      const countMismatch = scenario.endsWith("count");
      const countReview = vi.spyOn(counts, "readImageOutputCounts").mockResolvedValue([1]);
      if (scenario === "prior correction")
        classifyStep.mockResolvedValueOnce({
          claims: [{ kind: "completion", action: "generate_image", evidenceId: null }],
          documents: [],
          wrongLanguage: false,
          inventory: false,
        });
      classifyStep.mockRejectedValueOnce(new Error("Missing output review"));
      let attempts = 0;
      const model = new MastraLanguageModelV2Mock({
        doStream: async () => ({
          stream: toolBatch(
            [
              scenario === "mixed mutation"
                ? ["move", "move_shape", { shapeId: "shape:fixture", x: 5, y: 5 }]
                : ["read", "read_canvas", {}],
              [
                "apple",
                "generate_image",
                {
                  prompt: "Product photo of an apple",
                  artifactIntent: "apple",
                  numberOfImages:
                    countMismatch && (++attempts === 1 || scenario === "exhausted count") ? 2 : 1,
                },
              ],
            ],
            "Unverified claim.",
          ),
        }),
      });
      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn() },
        model: model as unknown as MastraAgentLanguageModel,
        identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
        request: {
          system: [],
          initialMessages: [{ role: "user", content: userMessage }],
          tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter((t) =>
            ["generate_image", "read_canvas", "move_shape"].includes(t.name),
          ),
          maxOutputTokens: 8192,
          disableParallelToolCalls: false,
        },
        runId,
        projectId,
        userId,
        userMessage,
        aiService: createMockServices().aiService,
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 640, h: 480 },
        },
        enableCanvasHarness: true,
      });
      countReview.mockRestore();
      if (countMismatch) {
        const [first] = await db
          .select()
          .from(agentSteps)
          .where(eq(agentSteps.runId, runId))
          .orderBy(asc(agentSteps.turnIndex));
        expect(first.responseContent).toMatchObject({
          rejectedToolNames: ["read_canvas", "generate_image"],
        });
      }
      if (scenario === "exhausted count" || scenario === "mixed mutation") {
        expect(mockSubmitGenerationTask).not.toHaveBeenCalled();
        return;
      }
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      expect(mockSubmitGenerationTask.mock.calls[0]?.[0].request.numberOfImages).toBe(1);
      expect(model.doStreamCalls).toHaveLength(scenario === "outage" ? 1 : 2);
      const history = await loadAgentMessagePage(projectId, { direction: "older" });
      const assistant = history.messages.find((m) => m.role === "assistant")!;
      expect(assistant.run?.status).toBe("completed");
      const events = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));
      expect(
        events.filter(
          (row) => row.type === "tool_status" && "taskId" in row.payload && row.payload.taskId,
        ),
      ).toHaveLength(1);
      expect(assistant.content.filter((s) => s.type === "text")).toEqual([
        { type: "text", content: "Generation submitted. Check the canvas for progress." },
      ]);
    },
  );

  it.each([
    "matched",
    "unknown count",
    "submission",
    "other operation",
    "mixed claims",
    "wrong evidence",
    "content block",
    "bad input",
    "silent repair",
  ])(
    "rejects unsupported prose without replaying a verified single image proposal (%s)",
    async (scenario) => {
      const userId = "agent-v2-generation-user";
      const userMessage = "Change this product to blue.";
      const { runId } = await startAgentRun({
        userId,
        projectId,
        model: "fixture",
        selectedSkillId: null,
        userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
      });
      const countsSpy = vi
        .spyOn(counts, "readImageOutputCounts")
        .mockResolvedValue(scenario === "unknown count" ? [] : [1]);
      const repair = scenario === "bad input" || scenario === "silent repair";
      const single = scenario === "matched" || scenario === "content block";
      if (scenario === "content block")
        mockSubmitGenerationTask.mockRejectedValueOnce(
          new GenerationTaskSubmissionError("Blocked", 403, "GENERATION_CONTENT_BLOCKED"),
        );

      const name = scenario === "other operation" ? "move_shape" : "generate_image";
      const call: [string, string, object] = [
        "edit",
        "generate_image",
        { prompt: "Make the product blue", artifactIntent: "blue product" },
      ];
      classifyStep.mockResolvedValueOnce({
        claims: [
          {
            kind: scenario === "submission" ? "submission" : "completion",
            action: name,
            evidenceId: scenario === "wrong evidence" ? "old-task" : null,
          },
          ...(scenario === "mixed claims"
            ? [{ kind: "submission" as const, action: "generate_video", evidenceId: null }]
            : []),
        ],
        inventory: false,
        wrongLanguage: false,
        documents: [],
      });
      let attempt = 0;
      const model = new MastraLanguageModelV2Mock({
        doStream: async () => ({
          stream:
            ++attempt === 1
              ? toolBatch(
                  repair
                    ? [["invalid", "generate_image", { ...call[2], unsupportedParameter: true }]]
                    : [call],
                  "I changed it to blue.",
                )
              : toolBatch([call], scenario === "silent repair" ? undefined : "I will change it."),
        }),
      });
      const writeSSE = vi.fn(async () => {});
      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        model: model as unknown as MastraAgentLanguageModel,
        identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
        request: {
          system: [],
          initialMessages: [{ role: "user", content: userMessage }],
          tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
            (t) => t.name === "generate_image",
          ),
          maxOutputTokens: 8192,
          disableParallelToolCalls: false,
        },
        runId,
        projectId,
        userId,
        userMessage,
        aiService: createMockServices().aiService,
      });
      countsSpy.mockRestore();
      const rows = await db
        .select()
        .from(agentSteps)
        .where(eq(agentSteps.runId, runId))
        .orderBy(asc(agentSteps.turnIndex));
      const review = classifyStep.mock.calls[0]?.[0];
      expect(review?.calls).toHaveLength(1);
      expect(model.doStreamCalls).toHaveLength(single ? 1 : 2);
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const history = await loadAgentMessagePage(projectId, { direction: "older" });
      const assistant = history.messages.find((m) => m.role === "assistant")!;
      expect(assistant.run?.status).toBe("completed");
      const replay = await db.select().from(agentEvents).where(eq(agentEvents.runId, runId));
      expect(JSON.stringify([assistant, replay, writeSSE.mock.calls])).not.toContain(
        "I changed it",
      );
      if (scenario === "content block") {
        expect(JSON.stringify(assistant.content)).toContain("content policy");
        expect(JSON.stringify(assistant.content)).not.toContain("Generation submitted");
      } else if (single) {
        const notice = "Generation submitted. Check the canvas for progress.";
        expect(assistant.content).toContainEqual({ type: "text", content: notice });
        expect(rows[0].responseContent).toMatchObject({
          discarded: true,
          messageTexts: [notice],
          processorCorrections: ["IMAGE_NARRATION_REPLACED"],
        });
      } else if (repair) {
        const text =
          scenario === "silent repair"
            ? "Generation submitted. Check the canvas for progress."
            : "I will change it.";
        expect(assistant.content.filter((s) => s.type === "text")).toEqual([
          { type: "text", content: text },
        ]);
        expect(
          replay.filter(
            (e) =>
              e.type === "text_segment" && "role" in e.payload && e.payload.role === "assistant",
          ),
        ).toMatchObject([{ payload: { text } }]);
        expect(rows[0].responseContent).toMatchObject({
          discarded: true,
          messageTexts: [],
          processorCorrections: expect.arrayContaining(["IMAGE_NARRATION_SUPPRESSED"]),
        });
        expect(rows[1].responseContent).toMatchObject({
          discarded: false,
          messageTexts: [text],
          processorCorrections: expect.arrayContaining(["IMAGE_NARRATION_SUPPRESSED"]),
        });
      } else {
        expect(rows[0].responseContent).toMatchObject({
          discarded: true,
          modelToolUseBlocks: [],
          rejectedToolNames: ["generate_image"],
        });
      }
    },
  );

  it.each(["submitted", "blocked", "review unavailable"])(
    "ends the Agent turn after generation (%s)",
    async (scenario) => {
      const blocked = scenario === "blocked";
      if (scenario === "review unavailable")
        classifyStep.mockRejectedValueOnce(new Error("review timed out"));
      const reason = {
        code: "INSUFFICIENT_BALANCE",
        requiredMicroUsd: 1_500_000,
        balanceMicroUsd: 250_000,
      };
      if (blocked)
        mockSubmitGenerationTask.mockRejectedValueOnce(
          new GenerationTaskSubmissionError(
            "Insufficient balance to submit generation task",
            402,
            reason.code,
            { requiredMicroUsd: reason.requiredMicroUsd, balanceMicroUsd: reason.balanceMicroUsd },
          ),
        );
      const { aiService } = createMockServices();
      const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter(
        (tool) => tool.name === "generate_image",
      );
      const request: AgentModelSessionRequest = {
        system: [{ text: "Use the required tool once." }],
        initialMessages: [{ role: "user", content: "Generate one red apple product image." }],
        tools,
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
        requiredToolName: "generate_image",
      };
      const { runId, userMessageId } = await startAgentRun({
        projectId,
        userId: "agent-v2-generation-user",
        model: "deepseek-v4-flash-vision-exp",
        selectedSkillId: null,
        userMessage: {
          text: "Generate one red apple product image.",
          content: [{ type: "text", content: "Generate one red apple product image." }],
        },
      });
      const model = new MastraLanguageModelV2Mock({
        doStream: {
          stream: streamParts([
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "message" },
            { type: "text-delta", id: "message", delta: "I'll generate the product image." },
            { type: "text-end", id: "message" },
            { type: "tool-input-start", id: "call-generate", toolName: "generate_image" },
            {
              type: "tool-input-delta",
              id: "call-generate",
              delta: JSON.stringify({
                prompt: "A retail-ready studio product image of one red apple.",
                artifactIntent: "red apple ecommerce product hero",
                numberOfImages: 1,
              }),
            },
            { type: "tool-input-end", id: "call-generate" },
            ...(blocked
              ? [
                  { type: "tool-input-start", id: "call-second", toolName: "generate_image" },
                  {
                    type: "tool-input-delta",
                    id: "call-second",
                    delta: JSON.stringify({
                      prompt: "A second product hero",
                      artifactIntent: "product hero",
                    }),
                  },
                  { type: "tool-input-end", id: "call-second" },
                ]
              : []),
            {
              type: "finish",
              finishReason: "tool-calls",
              usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
            },
          ]),
        },
      });

      const writeSSE = vi.fn(async () => undefined);
      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE },
        model: model as unknown as MastraAgentLanguageModel,
        identity: {
          provider: "deepseek",
          protocol: "openai-chat-completions",
          model: "deepseek-v4-flash-vision-exp",
        },
        request,
        runId,
        userMessageId,
        projectId,
        userId: "agent-v2-generation-user",
        userMessage: "Generate one red apple product image.",
        aiService,
      });

      expect(model.doStreamCalls).toHaveLength(1);
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(1);
      const [run] = await db
        .select({ status: agentRuns.status })
        .from(agentRuns)
        .where(eq(agentRuns.id, runId));
      const [assistant] = await db
        .select({ content: agentMessages.content })
        .from(agentMessages)
        .where(eq(agentMessages.role, "assistant"));
      expect(run.status).toBe(blocked ? "blocked" : "completed");
      if (blocked) {
        expect(writeSSE).toHaveBeenCalledWith({
          event: "done",
          data: JSON.stringify({ runId, status: "blocked", reason, limitReason: null }),
        });
        expect(assistant.content.some((segment) => segment.type === "generation_task")).toBe(false);
        expect(assistant.content).toContainEqual({
          type: "text",
          content:
            "Your balance isn't enough for this request: it needs $1.50 and $0.25 is available. Add balance to continue.",
        });
        const blockedAction = assistant.content.find(
          (segment) => segment.type === "action" && segment.action.errorCode === reason.code,
        );
        expect(blockedAction).toBeDefined();
        const history = await loadAgentMessagePage(projectId, { direction: "older" });
        expect(history.messages.find((message) => message.role === "assistant")?.run).toEqual({
          runId,
          status: "blocked",
          reason,
        });
        return;
      }
      expect(assistant.content).toContainEqual(
        expect.objectContaining({ type: "generation_task", taskId: "task-agent-v2-image" }),
      );
      if (scenario === "review unavailable") {
        expect(assistant.content.filter((s) => s.type === "text")).toEqual([
          { type: "text", content: "Generation submitted. Check the canvas for progress." },
        ]);
        expect(JSON.stringify(writeSSE.mock.calls)).not.toContain("I'll generate");
      }
    },
  );
  it.each([
    "different ID",
    "dropped ID",
    "valid ID",
    "already submitted",
    "cancel",
    "timeout",
    "trace write failure",
  ] as const)(
    "preserves the image edit and its ordered trace after a missing reference (%s)",
    async (scenario) => {
      const userMessage = "Lighten the background of the illustrated postcard.";
      const userId = "agent-v2-generation-user";
      const { runId } = await startAgentRun({
        projectId,
        userId,
        model: "fixture",
        selectedSkillId: null,
        userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
      });
      const generation = {
        prompt: "Postcard with a lighter background",
        artifactIntent: "edited postcard",
      };
      const cancelRequested = scenario === "cancel" || scenario === "trace write failure";
      const interrupted = cancelRequested || scenario === "timeout";
      if (scenario === "trace write failure")
        vi.spyOn(persistence, "persistAgentTurn").mockRejectedValueOnce(
          new Error("fixture trace failure"),
        );
      let cancel = () => {};
      let step = 0;
      const model = new MastraLanguageModelV2Mock({
        doStream: async ({ abortSignal }) => {
          step++;
          if (step === 1)
            return {
              stream: toolBatch([
                ["inspect-missing", "inspect_image", { referenceId: "missing-a" }],
              ]),
            };
          if (step === 2) return { stream: toolBatch([["read-canvas", "read_canvas", {}]]) };
          if (step !== 3) throw new Error("Unexpected additional model step");
          if (interrupted) {
            if (cancelRequested) cancel();
            return {
              stream: new ReadableStream({
                start(controller) {
                  const stop = () => controller.error(new DOMException("Aborted", "AbortError"));
                  if (abortSignal?.aborted) stop();
                  else abortSignal?.addEventListener("abort", stop, { once: true });
                },
              }),
            };
          }
          const correction =
            scenario === "dropped ID"
              ? generation
              : {
                  ...generation,
                  referenceIds: [scenario === "valid ID" ? "postcard" : "missing-b"],
                };
          const batch: Array<[string, string, object]> = [
            ["corrected", "generate_image", correction],
          ];
          if (scenario === "already submitted")
            batch.unshift([
              "submitted",
              "generate_image",
              { ...generation, referenceIds: ["postcard"] },
            ]);
          if (scenario !== "valid ID") batch.push(["extra", "generate_image", generation]);
          return { stream: toolBatch(batch) };
        },
      });
      const tools = (await buildAgentTools({ includeV2CanvasTools: true })).filter((tool) =>
        ["inspect_image", "generate_image", "read_canvas"].includes(tool.name),
      );
      const writeSSE = vi.fn(async (_event: { event: string; data: string }) => {});
      await runMastraAgentRuntime({
        stream: {
          aborted: false,
          onAbort: (callback) => {
            cancel = callback;
          },
          writeSSE,
        },
        model: model as unknown as MastraAgentLanguageModel,
        identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
        request: {
          system: [],
          initialMessages: [{ role: "user", content: userMessage }],
          tools,
          maxOutputTokens: 1024,
          disableParallelToolCalls: false,
        },
        runId,
        projectId,
        userId,
        userMessage,
        aiService: createMockServices().aiService,
        canvasContext: {
          shapes: [],
          selectedShapeIds: [],
          viewportBounds: { x: 0, y: 0, w: 640, h: 480 },
        },
        enableCanvasHarness: true,
        referenceCatalog: [
          {
            id: "postcard",
            url: postcardUrl,
            label: "Postcard",
            source: "attached",
            currentTurn: true,
          },
        ],
        timeoutMs: scenario === "timeout" ? 1500 : 10000,
      });

      expect(step).toBe(3);
      const expectedCalls = ["inspect-missing", "read-canvas"];
      if (scenario === "already submitted") expectedCalls.push("submitted");
      if (!interrupted) expectedCalls.push("corrected");
      if (scenario === "trace write failure") {
        expect(persistence.persistAgentTurn).toHaveBeenCalledTimes(1);
        vi.restoreAllMocks();
        expectedCalls.length = 0;
      }
      const steps = await db
        .select()
        .from(agentSteps)
        .where(eq(agentSteps.runId, runId))
        .orderBy(asc(agentSteps.turnIndex));
      expect(steps.map((row) => row.turnIndex)).toEqual(steps.map((_, index) => index));
      expect(
        steps.flatMap((row) =>
          (
            row.responseContent as { toolUseBlocks: Array<{ toolUseId: string }> }
          ).toolUseBlocks.map((tool) => tool.toolUseId),
        ),
      ).toEqual(expectedCalls);
      const events = await db
        .select()
        .from(agentEvents)
        .where(eq(agentEvents.runId, runId))
        .orderBy(asc(agentEvents.sequence));
      for (const type of ["tool_call", "tool_status"]) {
        expect(
          events
            .filter((event) => event.type === type)
            .map((event) => (event.payload as { toolCallId: string }).toolCallId),
        ).toEqual(expectedCalls);
      }
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(
        scenario === "valid ID" || scenario === "already submitted" ? 1 : 0,
      );
      const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
      if (scenario === "valid ID") {
        expect(run.status).toBe("completed");
        expect(mockSubmitGenerationTask.mock.calls[0]?.[0]).toMatchObject({
          request: { referenceImages: [postcardUrl] },
        });
      } else if (cancelRequested) {
        expect(run.status).toBe("cancelled");
        expect(events.some((event) => event.type === "error")).toBe(false);
      } else {
        expect(run.status).toBe("failed");
        const expectedCode = interrupted ? "AGENT_RUNTIME_TIMEOUT" : "MODEL_REFERENCE_NOT_FOUND";
        const [assistant] = await db
          .select()
          .from(agentMessages)
          .where(eq(agentMessages.id, run.assistantMessageId!));
        expect(assistant.content).toContainEqual(
          expect.objectContaining({
            type: "error",
            code: expectedCode,
            ...(!interrupted && {
              message: expect.stringContaining("Select it on the canvas"),
              retryable: false,
            }),
          }),
        );
        if (scenario === "already submitted") {
          expect(assistant.content).toContainEqual(
            expect.objectContaining({ type: "generation_task", taskId: "task-agent-v2-image" }),
          );
          expect(assistant.content).toContainEqual(
            expect.objectContaining({
              type: "error",
              message: expect.stringContaining("submitted tasks"),
            }),
          );
        }
        expect(events.at(-1)).toMatchObject({ type: "error", payload: { code: expectedCode } });
        expect(writeSSE.mock.calls.map(([event]) => event.event)).not.toContain("done");
      }
    },
  );
  it.each([
    "reissues only the rejected call",
    "repeats the submitted call",
    "repeats the submitted call with a rephrased prompt",
    "tries to submit an extra unrequested call",
  ] as const)(
    "lets the model repair a schema-rejected sibling of a submitted generation (%s)",
    async (scenario) => {
      const userMessage = "Make version A and version B, one image each.";
      const userId = "agent-v2-generation-user";
      const { runId, userMessageId } = await startAgentRun({
        projectId,
        userId,
        model: "fixture",
        selectedSkillId: null,
        userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
      });
      const versionA = { prompt: "Poster version A pasted on a wall", artifactIntent: "poster A" };
      const versionB = { prompt: "Poster version B as a flat print", artifactIntent: "poster B" };
      const repairBatch: Array<[string, string, object]> = [
        ["call-a2", "generate_image", versionA],
      ];
      if (scenario === "repeats the submitted call") {
        repairBatch.unshift(["call-b2", "generate_image", versionB]);
      } else if (scenario === "repeats the submitted call with a rephrased prompt") {
        repairBatch.unshift([
          "call-b2",
          "generate_image",
          { prompt: "Poster version B flat studio print, reworded", artifactIntent: "Poster B" },
        ]);
      } else if (scenario === "tries to submit an extra unrequested call") {
        repairBatch.push([
          "call-c2",
          "generate_image",
          { prompt: "Extra unrequested poster version C", artifactIntent: "poster C" },
        ]);
      }
      let step = 0;
      const model = new MastraLanguageModelV2Mock({
        doStream: async () => {
          step++;
          if (step === 1)
            return {
              stream: toolBatch([
                // The strict tool schema rejects the extra key before the tool executes.
                ["call-a", "generate_image", { ...versionA, prompt_note: "wall texture" }],
                ["call-b", "generate_image", versionB],
              ]),
            };
          if (step === 2) return { stream: toolBatch(repairBatch) };
          throw new Error("Unexpected extra model call");
        },
      });
      mockSubmitGenerationTask
        .mockResolvedValueOnce({ id: "task-b", status: "queued" })
        .mockResolvedValueOnce({ id: "task-a", status: "queued" });

      await runMastraAgentRuntime({
        stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => undefined) },
        model: model as unknown as MastraAgentLanguageModel,
        identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
        request: {
          system: [{ text: "Generate every requested version." }],
          initialMessages: [{ role: "user", content: userMessage }],
          tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
            (tool) => tool.name === "generate_image",
          ),
          maxOutputTokens: 8192,
          disableParallelToolCalls: false,
        },
        runId,
        userMessageId,
        projectId,
        userId,
        userMessage,
        aiService: createMockServices().aiService,
      });

      expect(model.doStreamCalls).toHaveLength(2);
      const repairPrompt = JSON.stringify(model.doStreamCalls[1]?.prompt);
      expect(repairPrompt).toContain("prompt_note");
      expect(repairPrompt).toContain("Sibling repair step (server-owned):");
      expect(repairPrompt).toContain("task-b");
      expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(2);
      const [run] = await db
        .select({ status: agentRuns.status })
        .from(agentRuns)
        .where(eq(agentRuns.id, runId));
      expect(run.status).toBe("completed");
      const steps = await db
        .select({ responseContent: agentSteps.responseContent })
        .from(agentSteps)
        .where(eq(agentSteps.runId, runId))
        .orderBy(asc(agentSteps.turnIndex));
      expect(steps[0]?.responseContent).toMatchObject({
        toolUseBlocks: expect.arrayContaining([expect.objectContaining({ toolUseId: "call-a" })]),
      });
      const events = await db
        .select({ type: agentEvents.type, payload: agentEvents.payload })
        .from(agentEvents)
        .where(eq(agentEvents.runId, runId))
        .orderBy(asc(agentEvents.sequence));
      expect(events).toContainEqual(
        expect.objectContaining({
          type: "tool_status",
          payload: expect.objectContaining({
            toolCallId: "call-a",
            status: "error",
            errorCode: "MODEL_TOOL_INPUT_INVALID",
          }),
        }),
      );
    },
  );

  it("lets the model repair a sibling that failed with a recoverable MODEL_* error during execution", async () => {
    const userMessage = "Make version A and version B, one image each.";
    const userId = "agent-v2-generation-user";
    const { runId, userMessageId } = await startAgentRun({
      projectId,
      userId,
      model: "fixture",
      selectedSkillId: null,
      userMessage: { text: userMessage, content: [{ type: "text", content: userMessage }] },
    });
    const versionA = { prompt: "Poster version A pasted on a wall", artifactIntent: "poster A" };
    const versionB = { prompt: "Poster version B as a flat print", artifactIntent: "poster B" };
    let step = 0;
    const model = new MastraLanguageModelV2Mock({
      doStream: async () => {
        step++;
        if (step === 1)
          return {
            stream: toolBatch([
              // Passes Zod schema, then fails inside handleGenerateImage with MODEL_IMAGE_DIMENSIONS_INVALID.
              ["call-a", "generate_image", { ...versionA, width: 1001, height: 1000 }],
              ["call-b", "generate_image", versionB],
            ]),
          };
        if (step === 2) return { stream: toolBatch([["call-a2", "generate_image", versionA]]) };
        throw new Error("Unexpected extra model call");
      },
    });
    mockSubmitGenerationTask
      .mockResolvedValueOnce({ id: "task-b", status: "queued" })
      .mockResolvedValueOnce({ id: "task-a", status: "queued" });

    await runMastraAgentRuntime({
      stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => undefined) },
      model: model as unknown as MastraAgentLanguageModel,
      identity: { provider: "deepseek", protocol: "openai-chat-completions", model: "fixture" },
      request: {
        system: [{ text: "Generate every requested version." }],
        initialMessages: [{ role: "user", content: userMessage }],
        tools: (await buildAgentTools({ includeV2CanvasTools: true })).filter(
          (tool) => tool.name === "generate_image",
        ),
        maxOutputTokens: 8192,
        disableParallelToolCalls: false,
      },
      runId,
      userMessageId,
      projectId,
      userId,
      userMessage,
      aiService: createMockServices().aiService,
    });

    expect(model.doStreamCalls).toHaveLength(2);
    expect(mockSubmitGenerationTask).toHaveBeenCalledTimes(2);
    const [run] = await db
      .select({ status: agentRuns.status })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    expect(run.status).toBe("completed");
  });
});

function streamParts(parts: unknown[]): ReadableStream {
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
}

function toolBatch(calls: Array<[string, string, object]>, text?: string) {
  return streamParts([
    { type: "stream-start", warnings: [] },
    ...(text
      ? [
          { type: "text-start", id: "message" },
          { type: "text-delta", id: "message", delta: text },
          { type: "text-end", id: "message" },
        ]
      : []),
    ...calls.flatMap(([id, toolName, input]) => [
      { type: "tool-input-start", id, toolName },
      { type: "tool-input-delta", id, delta: JSON.stringify(input) },
      { type: "tool-input-end", id },
    ]),
    {
      type: "finish",
      finishReason: "tool-calls",
      usage: { inputTokens: 8, outputTokens: 4, totalTokens: 12 },
    },
  ]);
}

describe("insufficient balance message", () => {
  it("answers in the user's language and only quotes amounts it has", () => {
    expect(
      buildInsufficientBalanceMessage(
        { code: "INSUFFICIENT_BALANCE", requiredMicroUsd: 1_500_000, balanceMicroUsd: 250_000 },
        "帮我生成一张苹果图片",
      ),
    ).toBe("余额不足，无法完成这次请求：需要 $1.50，当前可用 $0.25。充值后可继续。");
    expect(
      buildInsufficientBalanceMessage({ code: "INSUFFICIENT_BALANCE" }, "Generate an apple"),
    ).toBe("Your balance isn't enough for this request. Add balance to continue.");
  });
});
