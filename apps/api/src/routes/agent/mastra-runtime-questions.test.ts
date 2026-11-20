import { randomUUID } from "node:crypto";
import { Agent } from "@mastra/core/agent";
import { InMemoryStore } from "@mastra/core/storage";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { type AgentQuestionPrompt, publicMediaAssets } from "@repo/shared";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { submitGenerationTask } from "../../lib/generation-task-service";
import { writeSessionLog } from "./agent-logger";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import { persistAgentTurn, persistCanvasDispatch } from "./agent-runtime-persistence";
import { readMastraQuestionCheckpoint } from "./mastra-question";
import { runMastraAgentRuntime } from "./mastra-runtime";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import { buildAgentTools } from "./tools";

vi.mock("../../lib/generation-task-service", async () => ({
  GenerationTaskSubmissionError: (await import("../../lib/generation-task-service-helpers"))
    .GenerationTaskSubmissionError,
  submitGenerationTask: vi.fn(async () => ({ id: "job", status: "queued" })),
}));
vi.mock("../../db", () => ({
  db: new Proxy(
    {},
    {
      get() {
        throw new Error("Unexpected database access in question unit test");
      },
    },
  ),
}));
vi.mock("./question-canvas-context", () => ({
  loadQuestionCanvasContext: vi.fn(async (_projectId, _userId, canvasContext) => ({
    canvasContext,
    revision: 1,
  })),
}));
vi.mock("./agent-run-persistence", () => ({
  finalizeAgentRun: vi.fn(async () => ({ status: "finalized" })),
  failAgentRun: vi.fn(async () => ({ status: "failed" })),
}));
vi.mock("./agent-runtime-persistence", () => ({
  persistAgentTurn: vi.fn(),
  persistAgentTurnEvents: vi.fn(),
  persistCanvasDispatch: vi.fn(),
  writeAgentEvent: vi.fn(),
}));
vi.mock("./agent-logger", () => ({ createTurnLog: vi.fn(), writeSessionLog: vi.fn() }));
vi.mock("./canvas-action-ack-wait", () => ({
  waitForCanvasActionAcks: vi.fn(
    async ({ toolCallIds }) =>
      new Map([
        [
          toolCallIds[0],
          {
            status: "success",
            canvasContext: {
              shapes: [],
              selectedShapeIds: [],
              viewportBounds: { x: 0, y: 0, w: 500, h: 500 },
            },
          },
        ],
      ]),
  ),
}));
beforeEach(() => vi.clearAllMocks());

type Questions = NonNullable<RunMastraAgentRuntimeParams["questions"]>;
function call(id: string, toolName: string, input: unknown) {
  return [
    { type: "tool-input-start", id, toolName },
    { type: "tool-input-delta", id, delta: JSON.stringify(input) },
    { type: "tool-input-end", id },
  ];
}
const first: AgentQuestionPrompt = { kind: "text", prompt: "Which audience?" };
const second: AgentQuestionPrompt = {
  kind: "single",
  prompt: "Which color?",
  options: ["red", "blue"],
};

async function fixture(replies: unknown[][]) {
  const model = new MastraLanguageModelV2Mock({
    doStream: async (): Promise<{ stream: ReadableStream }> => {
      const parts = replies.shift();
      if (!parts) throw new Error("Unexpected extra model call");
      const toolCall = parts.some((part) => (part as { type: string }).type === "tool-input-start");
      return {
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            for (const part of parts) controller.enqueue(part);
            controller.enqueue({
              type: "finish",
              finishReason: toolCall ? "tool-calls" : "stop",
              usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
            });
            controller.close();
          },
        }),
      };
    },
  });
  const storage = new InMemoryStore();
  const runId = randomUUID();
  const onSuspend = vi.fn<Questions["onSuspend"]>(async ({ toolCallId, question }) => {
    expect(await readMastraQuestionCheckpoint(storage, runId)).toEqual({ toolCallId, question });
  });
  const beforeSuspend = vi.fn<NonNullable<Questions["beforeSuspend"]>>(async () => {});
  const questions = { storage, onSuspend, beforeSuspend };
  const params: RunMastraAgentRuntimeParams = {
    runId,
    projectId: randomUUID(),
    userId: "user",
    userMessage: "Write a note and ask about the design.",
    identity: { provider: "mock", model: "mock", protocol: "openai-chat-completions" },
    model: model as unknown as RunMastraAgentRuntimeParams["model"],
    aiService: {} as RunMastraAgentRuntimeParams["aiService"],
    stream: { aborted: false, onAbort: vi.fn(), writeSSE: vi.fn(async () => {}) },
    waitForCanvasActionAcknowledgements: true,
    request: {
      system: [{ text: "Ask if needed." }],
      initialMessages: [{ role: "user", content: "Write a note and ask about the design." }],
      tools: (await buildAgentTools()).filter((t) => t.name === "create_script"),
      maxOutputTokens: 256,
      disableParallelToolCalls: true,
    },
    questions,
  };
  return { params, onSuspend, beforeSuspend, questions, model };
}

it("resumes two questions under the original run and preserves the pre-question action exactly once", async () => {
  const { params, onSuspend, beforeSuspend, questions, model } = await fixture([
    [
      ...call("note", "create_script", {
        title: "Note",
        content: "Design",
        position: { x: 1, y: 2 },
      }),
      ...call("q1", "ask_user", first),
    ],
    call("q2", "ask_user", second),
    [
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "<message>Blue for readers.</message>" },
      { type: "text-end", id: "t" },
    ],
  ]);
  await runMastraAgentRuntime(params);
  expect(failAgentRun).not.toHaveBeenCalled();
  expect(finalizeAgentRun).not.toHaveBeenCalled();
  expect(onSuspend.mock.calls[0]?.[0]).toMatchObject({
    toolCallId: "q1",
    question: first,
    assistantSegments: [expect.objectContaining({ type: "action" })],
  });
  for (const [index, answer] of ["readers", "blue"].entries()) {
    const pending = onSuspend.mock.calls[index]![0];
    const stepOffset = vi.mocked(persistAgentTurn).mock.calls.length;
    await runMastraAgentRuntime({
      ...params,
      questions: {
        ...questions,
        resume: {
          toolCallId: pending.toolCallId,
          question: pending.question,
          answer,
          priorSegments: pending.assistantSegments,
          stepOffset,
        },
      },
    });
  }
  expect(beforeSuspend.mock.calls.map(([id]) => id)).toEqual(["q1", "q2"]);
  expect(onSuspend.mock.calls.map(([q]) => q.toolCallId)).toEqual(["q1", "q2"]);
  expect(model.doStreamCalls).toHaveLength(3);
  expect(JSON.stringify(model.doStreamCalls.at(-1)?.prompt)).toContain("readers");
  expect(JSON.stringify(model.doStreamCalls.at(-1)?.prompt)).toContain("blue");
  expect(persistCanvasDispatch).toHaveBeenCalledTimes(1);
  expect(vi.mocked(persistAgentTurn).mock.calls.map(([turn]) => turn.turnIndex)).toEqual([0, 1, 2]);
  expect(finalizeAgentRun).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      runId: params.runId,
      status: "completed",
      assistantSegments: [
        expect.objectContaining({ type: "action" }),
        { type: "text", content: "Blue for readers." },
      ],
    }),
  );
});

it("leaves the native checkpoint recoverable when publishing the business question fails", async () => {
  const { params, questions, onSuspend } = await fixture([call("q1", "ask_user", first)]);
  params.request.requiredToolName = "create_script";
  onSuspend.mockRejectedValueOnce(new Error("receipt interrupted"));
  await expect(runMastraAgentRuntime(params)).rejects.toThrow("receipt interrupted");
  expect(await readMastraQuestionCheckpoint(questions.storage, params.runId)).toEqual({
    toolCallId: "q1",
    question: first,
  });
  expect(failAgentRun).not.toHaveBeenCalled();
  expect(finalizeAgentRun).not.toHaveBeenCalled();
});

it.each([false, true])(
  "suspends the paid tool before submission and keeps its operation key (image changes during clearance: %s)",
  async (changeDuringClearance) => {
    const { params, onSuspend, questions } = await fixture([
      [
        ...call("edit", "generate_image", {
          prompt: "Make the photo black and white.",
          artifactIntent: "Black and white photo",
          referenceIds: ["shape:a"],
        }),
        ...call("redundant-question", "ask_user", first),
      ],
    ]);
    params.request.tools = (await buildAgentTools()).filter(
      (tool) => tool.name === "generate_image",
    );
    params.userMessage = "Edit this photo to black and white.";
    params.trustedUserText = params.userMessage;
    params.request.initialMessages = [{ role: "user", content: params.userMessage }];
    const urls = [
      "/background-remover/portrait-original.webp",
      "/background-remover/portrait-cutout.webp",
    ].map((key) => publicMediaAssets[key].url);
    params.canvasContext = {
      viewportBounds: { x: 0, y: 0, w: 500, h: 500 },
      selectedShapeIds: [],
      shapes: ["shape:a", "shape:b"].map((id, index) => ({
        id,
        type: "image",
        x: index * 100,
        y: 0,
        w: 100,
        h: 100,
        props: { assetUrl: urls[index] },
      })),
    };
    await runMastraAgentRuntime(params);
    expect(submitGenerationTask).not.toHaveBeenCalled();
    let selectedUrl = urls[1];
    const rounds = changeDuringClearance ? 2 : 1;
    for (let index = 0; index < rounds; index++) {
      expect(submitGenerationTask).not.toHaveBeenCalled();
      const pending = onSuspend.mock.calls[index]![0];
      expect(pending.toolCallId).toBe("edit");
      if (pending.question.kind !== "image") throw new Error("missing image question");
      const candidate = pending.question.candidates.find((c) => c.shapeId === "shape:b")!;
      if (index === 0 && changeDuringClearance) {
        const updatedCanvas = structuredClone(params.canvasContext);
        selectedUrl = Object.values(publicMediaAssets).find(
          (asset) => asset.contentType.startsWith("image/") && !urls.includes(asset.url),
        )!.url;
        updatedCanvas.shapes[1].props = { assetUrl: selectedUrl };
        vi.mocked(loadQuestionCanvasContext).mockResolvedValueOnce({
          canvasContext: updatedCanvas,
          revision: 2,
        });
      }
      if (index === 1) expect(candidate.url).toBe(selectedUrl);
      await runMastraAgentRuntime({
        ...params,
        ...pending.updatedContext,
        questions: {
          ...questions,
          resume: {
            toolCallId: pending.toolCallId,
            question: pending.question,
            answer: candidate.id,
            stepOffset: 0,
            priorSegments: pending.assistantSegments,
          },
        },
      });
    }
    expect(submitGenerationTask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request: expect.objectContaining({ referenceImages: [selectedUrl] }),
      }),
      { idempotencyKey: `agent:${params.runId}:edit` },
    );
    expect(onSuspend).toHaveBeenCalledTimes(rounds);
    expect(failAgentRun).not.toHaveBeenCalled();
    expect(finalizeAgentRun).toHaveBeenCalledOnce();
  },
);

it("finishes an ordinary chat without accessing durable workflow storage", async () => {
  const { params, questions, beforeSuspend, onSuspend } = await fixture([
    [
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "<message>Hello.</message>" },
      { type: "text-end", id: "t" },
    ],
  ]);
  const getStore = vi.spyOn(questions.storage, "getStore");
  await runMastraAgentRuntime(params);
  expect(finalizeAgentRun).toHaveBeenCalledOnce();
  expect(getStore).not.toHaveBeenCalled();
  expect(beforeSuspend).not.toHaveBeenCalled();
  expect(onSuspend).not.toHaveBeenCalled();
});

it("only marks a continuation started at SDK entry and leaves earlier failures recoverable", async () => {
  const { params, onSuspend, questions } = await fixture([
    call("q1", "ask_user", first),
    [
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "<message>Understood.</message>" },
      { type: "text-end", id: "t" },
    ],
  ]);
  await runMastraAgentRuntime(params);
  const nativeResume = vi.spyOn(Agent.prototype, "resumeStream");
  onTestFinished(() => nativeResume.mockRestore());
  const begin = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(new Error("receipt unavailable"))
    .mockResolvedValue(undefined);
  const steering = {
    open: vi.fn(async () => {}).mockRejectedValueOnce(new Error("steering unavailable")),
    close: vi.fn(async () => {}),
    takePending: async () => [],
    markApplied: async () => [],
    closeOrDrain: async () => false,
  };
  const { toolCallId, question, assistantSegments } = onSuspend.mock.calls[0]![0];
  const continuation = {
    ...params,
    steering,
    questions: {
      ...questions,
      resume: {
        begin,
        toolCallId,
        question,
        answer: "readers",
        stepOffset: 0,
        priorSegments: assistantSegments,
      },
    },
  };
  await expect(runMastraAgentRuntime(continuation)).rejects.toThrow("steering unavailable");
  expect(begin).not.toHaveBeenCalled();
  await expect(runMastraAgentRuntime(continuation)).rejects.toThrow("receipt unavailable");
  expect(begin).toHaveBeenCalledTimes(1);
  expect(steering.close).toHaveBeenCalledTimes(2);
  expect(nativeResume).not.toHaveBeenCalled();
  expect(failAgentRun).not.toHaveBeenCalled();
  expect(finalizeAgentRun).not.toHaveBeenCalled();
  expect(writeSessionLog).not.toHaveBeenCalled();
  expect(await readMastraQuestionCheckpoint(questions.storage, params.runId)).toEqual({
    toolCallId,
    question,
  });
  await runMastraAgentRuntime(continuation);
  expect(begin).toHaveBeenCalledTimes(2);
  expect(nativeResume).toHaveBeenCalledOnce();
  expect(begin.mock.invocationCallOrder[1]).toBeLessThan(nativeResume.mock.invocationCallOrder[0]);
  expect(finalizeAgentRun).toHaveBeenCalledOnce();
});
