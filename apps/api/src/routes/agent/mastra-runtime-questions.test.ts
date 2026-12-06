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
import * as decompositionAvailability from "./decomposition-availability";
import { readMastraQuestionCheckpoint } from "./mastra-question";
import { runMastraAgentRuntime } from "./mastra-runtime";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { buildAgentSessionRequest } from "./model-request";
import { preparePinModelViews, restorePinModelViews } from "./pin-model-views";
import { pinnedModelInput } from "./pin-model-views.test-helpers";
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
  backfillPersistedStepTelemetry: vi.fn(async () => undefined),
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

async function fixture(replies: unknown[][], expectedImageCounts?: number[]) {
  const model = new MastraLanguageModelV2Mock({
    supportedUrls: { "image/*": [/^https:/] },
    ...(expectedImageCounts && {
      doGenerate: async () => ({
        content: [
          {
            type: "tool-call" as const,
            toolCallId: "count",
            toolName: "count_requested_images",
            input: JSON.stringify({ outputsPerDirection: expectedImageCounts }),
          },
        ],
        finishReason: "tool-calls" as const,
        usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        warnings: [],
      }),
    }),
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
    call("note", "create_script", {
      title: "Note",
      content: "Design",
      position: { x: 1, y: 2 },
    }),
    [...call("q1", "ask_user", first), ...call("q2", "ask_user", second)],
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
      call("edit", "generate_image", {
        prompt: "Make the photo black and white.",
        artifactIntent: "Black and white photo",
        referenceIds: ["shape:a"],
      }),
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
      expect.objectContaining({ idempotencyKey: `agent:${params.runId}:edit` }),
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

it.each([0, 1, 2])(
  "defers paid and canvas actions at position %i until all same-step questions are answered",
  async (position) => {
    const questionsOnly = [call("q1", "ask_user", first), call("q2", "ask_user", second)];
    questionsOnly.splice(position, 0, [
      ...call("old-paid", "generate_image", {
        prompt: "A generic poster with a default palette.",
        artifactIntent: "poster",
      }),
      ...call("old-canvas", "create_script", {
        title: "Unused",
        content: "Generic",
        position: { x: 0, y: 0 },
      }),
    ]);
    const { params, model, onSuspend, questions } = await fixture([
      questionsOnly.flat(),
      call("new-paid", "generate_image", {
        prompt: "A blue poster for readers.",
        artifactIntent: "Audience-specific poster",
      }),
    ]);
    params.request.tools = (await buildAgentTools()).filter((t) =>
      ["create_script", "generate_image"].includes(t.name),
    );
    params.userMessage = "Create a new poster after asking about its audience and color.";
    params.request.initialMessages = [{ role: "user", content: params.userMessage }];
    await runMastraAgentRuntime(params);
    const answers = ["readers", "blue"];
    for (const [index, answer] of answers.entries()) {
      const pending = onSuspend.mock.calls[index]?.[0];
      expect(pending?.toolCallId).toBe(`q${index + 1}`);
      expect(onSuspend).toHaveBeenCalledTimes(index + 1);
      expect(model.doStreamCalls).toHaveLength(1);
      expect(finalizeAgentRun).not.toHaveBeenCalled();
      expect(submitGenerationTask).not.toHaveBeenCalled();
      expect(persistCanvasDispatch).not.toHaveBeenCalled();
      if (!pending) throw new Error("Missing question");
      await runMastraAgentRuntime({
        ...params,
        ...pending.updatedContext,
        // Old suspended runs do not have the current-step flag in their business receipt.
        questionState: position === 2 ? undefined : pending.updatedContext?.questionState,
        questions: {
          ...questions,
          resume: {
            answer,
            toolCallId: pending.toolCallId,
            question: pending.question,
            priorSegments: pending.assistantSegments,
            stepOffset: 0,
          },
        },
      });
    }
    const nextPrompt = JSON.stringify(model.doStreamCalls[1]?.prompt);
    expect(nextPrompt).toContain("readers");
    expect(nextPrompt).toContain("blue");
    expect(nextPrompt).toContain("Not executed");
    expect(persistCanvasDispatch).not.toHaveBeenCalled();
    expect(submitGenerationTask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        request: expect.objectContaining({
          prompt: expect.stringContaining("A blue poster for readers."),
        }),
      }),
      expect.objectContaining({ idempotencyKey: `agent:${params.runId}:new-paid` }),
    );
    expect(finalizeAgentRun).toHaveBeenCalledOnce();
  },
);

it.each([
  ["missing prompt", call("bad", "ask_user", { kind: "single", options: ["A", "B"] })],
  [
    "duplicate options",
    call("bad", "ask_user", { kind: "multiple", prompt: "Which?", options: ["A", "A"] }),
  ],
  ["duplicate IDs", [...call("bad", "ask_user", first), ...call("bad", "ask_user", second)]],
  ["truncated call", [{ type: "tool-input-start", id: "bad", toolName: "ask_user" }]],
  [
    "malformed JSON",
    [
      { type: "tool-input-start", id: "bad", toolName: "ask_user" },
      { type: "tool-input-delta", id: "bad", delta: '{"kind":' },
      { type: "tool-input-end", id: "bad" },
    ],
  ],
] as const)("corrects %s before any action", async (_scenario, invalidQuestion) => {
  const stale = call("unanswered", "create_script", {
    title: "Draft",
    content: "Default",
    position: { x: 0, y: 0 },
  });
  const { params, onSuspend, model } = await fixture([
    [...stale, ...invalidQuestion],
    stale,
    call("fixed", "ask_user", first),
  ]);
  await runMastraAgentRuntime(params);
  expect(persistCanvasDispatch).not.toHaveBeenCalled();
  expect(model.doStreamCalls.length).toBe(3);
  expect(onSuspend.mock.calls.map(([pending]) => pending.toolCallId)).toEqual(["fixed"]);
  expect(finalizeAgentRun).not.toHaveBeenCalled();
  const persistedCorrections = vi
    .mocked(persistAgentTurn)
    .mock.calls.map(([turn]) => turn.turnResult.processorCorrections);
  expect(persistedCorrections[0]).toEqual([
    expect.stringMatching(/^ASK_USER_(BATCH_INVALID|DUPLICATE_ID|INCOMPLETE)$/),
  ]);
  expect(persistedCorrections[1]).toEqual(["ASK_USER_MULTI_PROMPT"]);
});

it.each(["1. 你选哪张图？\n2. 想要哪种风格？", "1) Which image? 2) Which style?"])(
  "requests a separate native answer for each numbered question in %s",
  async (prompt) => {
    const image = { kind: "single", prompt: "Which image?", options: ["Portrait", "Landscape"] };
    const style = { kind: "single", prompt: "Which style?", options: ["Ink", "Watercolor"] };
    const { params, questions, beforeSuspend, onSuspend, model } = await fixture([
      call("packed", "ask_user", { kind: "text", prompt }),
      call("incomplete", "ask_user", image),
      [...call("image", "ask_user", image), ...call("style", "ask_user", style)],
      [
        { type: "text-start", id: "t" },
        { type: "text-delta", id: "t", delta: "<message>Understood.</message>" },
        { type: "text-end", id: "t" },
      ],
    ]);
    await runMastraAgentRuntime(params);
    for (const [index, answer] of ["Portrait", "Ink"].entries()) {
      expect(beforeSuspend).toHaveBeenCalledTimes(index + 1);
      expect(onSuspend).toHaveBeenCalledTimes(index + 1);
      expect(model.doStreamCalls).toHaveLength(3);
      const pending = onSuspend.mock.calls[index]![0];
      expect(pending.question).toEqual(index === 0 ? image : style);
      await runMastraAgentRuntime({
        ...params,
        ...pending.updatedContext,
        questions: {
          ...questions,
          resume: {
            answer,
            toolCallId: pending.toolCallId,
            question: pending.question,
            priorSegments: pending.assistantSegments,
            stepOffset: index,
          },
        },
      });
    }
    expect(beforeSuspend.mock.calls.map(([id]) => id)).toEqual(["image", "style"]);
    const next = JSON.stringify(model.doStreamCalls[3]?.prompt);
    expect(next).toContain('"answer":"Portrait"');
    expect(next).toContain('"answer":"Ink"');
    expect(finalizeAgentRun).toHaveBeenCalledOnce();
  },
);

it.each([
  "You asked “Why now?” Which headline would you like?",
  'Which title do you prefer: 1) "Why now?" 2) "What next?"',
  "1. “我们去哪里？”\n2. “几点出发？”\n你更喜欢哪句标题？",
  "1. Portrait\n2. Landscape\nWhich image would you like?",
])("keeps a single decision with context or quoted questions intact: %s", async (prompt) => {
  const question = { kind: "text", prompt };
  const { params, model, onSuspend } = await fixture([call("one", "ask_user", question)]);
  await runMastraAgentRuntime(params);
  expect(model.doStreamCalls).toHaveLength(1);
  expect(onSuspend).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ toolCallId: "one", question }),
  );
});

async function layerRequest(
  userMessage: string,
  taskSummaries?: RunMastraAgentRuntimeParams["taskSummaries"],
) {
  const tools = (await buildAgentTools()).filter((t) =>
    ["generate_image", "decompose_image"].includes(t.name),
  );
  const canvasContext = {
    viewportBounds: { x: 0, y: 0, w: 500, h: 500 },
    selectedShapeIds: ["shape:a"],
    shapes: [
      {
        id: "shape:a",
        type: "image",
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        props: { assetUrl: publicMediaAssets["/background-remover/portrait-original.webp"].url },
      },
    ],
  };
  return {
    userMessage,
    trustedUserText: userMessage,
    canvasContext,
    taskSummaries,
    request: buildAgentSessionRequest({
      currentMessage: userMessage,
      chatHistory: [],
      tools,
      canvasContext,
      taskSummaries,
    }).request,
  };
}

function mockBriaAvailable() {
  const availability = vi
    .spyOn(decompositionAvailability, "briaDecompositionUnavailable")
    .mockReturnValue(undefined);
  onTestFinished(() => availability.mockRestore());
}

it.each([
  ["image to layers", "seedream-5-pro"],
  ["Use Bria to separate this image into editable layers.", "bria-ad-delayer"],
])(
  "recovers a refusal and rejects substitute generations before submitting %s",
  async (message, expectedModel) => {
    if (expectedModel === "bria-ad-delayer") mockBriaAvailable();
    const spoof = { prompt: "Draw a fresh layer", artifactIntent: "stand-in" };
    const { params, model } = await fixture([
      [
        { type: "text-start", id: "t" },
        {
          type: "text-delta",
          id: "t",
          delta: "<message>I cannot perform image layer decomposition.</message>",
        },
        { type: "text-end", id: "t" },
      ],
      [...call("fake-1", "generate_image", spoof), ...call("fake-2", "generate_image", spoof)],
      call("separate", "decompose_image", {}),
    ]);
    const route = await layerRequest(message);
    expect(route.request.requiredToolName).toBe("decompose_image");
    await runMastraAgentRuntime({ ...params, ...route });
    expect(model.doStreamCalls).toHaveLength(3);
    expect(model.doStreamCalls[0]?.toolChoice).toEqual({
      type: "tool",
      toolName: "decompose_image",
    });
    expect(model.doStreamCalls[0]?.tools?.map((t) => t.name)).toEqual(["decompose_image"]);
    expect(submitGenerationTask).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: "image_decompose",
        request: expect.objectContaining({ model: expectedModel }),
      }),
      expect.objectContaining({ idempotencyKey: `agent:${params.runId}:separate` }),
    );
    expect(finalizeAgentRun).toHaveBeenCalledOnce();
  },
);

it.each([
  ["How much does Bria cost?", false],
  ["Why not use Bria?", true],
])(
  "routes %s to accurate information or confirmation before any submission",
  async (message, needsConfirmation) => {
    mockBriaAvailable();
    const { params, model, onSuspend } = await fixture([call("bria", "decompose_image", {})]);
    const route = await layerRequest(
      message,
      needsConfirmation ? [{ id: "previous", type: "image_decompose", status: "succeeded" }] : [],
    );
    await runMastraAgentRuntime({ ...params, ...route });
    expect(model.doStreamCalls[0]?.toolChoice).toEqual({
      type: "tool",
      toolName: "decompose_image",
    });
    expect(submitGenerationTask).not.toHaveBeenCalled();
    if (needsConfirmation) {
      expect(onSuspend).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          toolCallId: "bria",
          question: expect.objectContaining({
            kind: "single",
            prompt: expect.stringContaining("credits"),
          }),
        }),
      );
    } else {
      expect(finalizeAgentRun).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          assistantSegments: expect.arrayContaining([
            expect.objectContaining({ type: "text", content: expect.stringContaining("credits") }),
          ]),
        }),
      );
    }
  },
);

it.each([
  "Generate a brand new poster.",
  "Generate a poster titled Bria.",
  "Remove the background from this photo.",
  "Explain the difference between layers and masks.",
  "Don't split this image into layers.",
])("preserves normal tool choice for %s", async (message) => {
  expect((await layerRequest(message)).request.requiredToolName).toBeUndefined();
});

it.each(["mixed", "duplicate"])("submits one decomposition task for a %s batch", async (kind) => {
  const sibling =
    kind === "mixed"
      ? call("extra", "generate_image", { prompt: "background layer", artifactIntent: "layer" })
      : call("extra", "decompose_image", {});
  const { params, model } = await fixture([
    [...call("bad", "decompose_image", {}), ...sibling],
    call("retried", "decompose_image", {}),
  ]);
  const route = await layerRequest("image to layers");
  await runMastraAgentRuntime({ ...params, ...route });
  expect(model.doStreamCalls).toHaveLength(kind === "mixed" ? 2 : 1);
  expect(submitGenerationTask).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ type: "image_decompose" }),
    expect.objectContaining({
      idempotencyKey: `agent:${params.runId}:${kind === "mixed" ? "retried" : "bad"}`,
    }),
  );
});

it("keeps the decomposition source picker available when the model omits a target", async () => {
  const { params, onSuspend } = await fixture([call("split", "decompose_image", {})]);
  const route = await layerRequest("image to layers");
  route.canvasContext.shapes.push({
    ...route.canvasContext.shapes[0],
    id: "shape:b",
    props: { assetUrl: publicMediaAssets["/background-remover/portrait-cutout.webp"].url },
  });
  route.canvasContext.selectedShapeIds = [];
  await runMastraAgentRuntime({ ...params, ...route });
  expect(onSuspend).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      toolCallId: "split",
      question: expect.objectContaining({ kind: "image", candidates: expect.any(Array) }),
    }),
  );
  expect(submitGenerationTask).not.toHaveBeenCalled();
});

it("suspends with byte-free pin references and restores the same model images from a verified original", async () => {
  const { params, beforeSuspend, questions, onSuspend, model } = await fixture([
    call("target", "ask_user", first),
    [
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "<message>Got it.</message>" },
      { type: "text-end", id: "t" },
    ],
  ]);
  const { url, deps, pins, images, initialMessages, canvasContext, bytes } = await pinnedModelInput(
    params.userId,
  );
  const request = { ...params.request, initialMessages };
  const prepared = preparePinModelViews(params.model, request, params.runId, images);
  await runMastraAgentRuntime({ ...params, ...prepared, imagePins: { carried: false, pins } });
  expect(onSuspend).toHaveBeenCalledOnce();
  const pending = onSuspend.mock.calls[0][0];
  const restored = {
    ...params,
    ...pending.updatedContext,
    imagePins: { carried: false, pins },
    canvasContext,
  };
  const store = await questions.storage.getStore("workflows");
  const snapshots = await Promise.all(
    ["agentic-loop", "executionWorkflow"].map((workflowName) =>
      store!.loadWorkflowSnapshot({ workflowName, runId: params.runId }),
    ),
  );
  for (const record of [...snapshots, beforeSuspend.mock.calls[0][2], pending.updatedContext]) {
    const saved = JSON.stringify(record);
    expect(saved).toContain("Berryon pin view");
    for (const value of bytes) expect(saved).not.toContain(value);
  }
  await expect(
    restorePinModelViews(params.model, restored, {
      ...deps,
      readBytes: async () => Buffer.from("changed-pixels"),
    }),
  ).rejects.toMatchObject({ code: "PIN_IMAGE_CHANGED" });
  await expect(
    restorePinModelViews(params.model, restored, {
      ...deps,
      accessibleKeys: async () => new Set(),
    }),
  ).rejects.toMatchObject({ code: "PIN_IMAGE_FORBIDDEN" });
  await runMastraAgentRuntime({
    ...restored,
    model: await restorePinModelViews(params.model, restored, deps),
    questions: {
      ...questions,
      resume: {
        toolCallId: "target",
        question: first,
        answer: "readers",
        stepOffset: 1,
        priorSegments: [],
      },
    },
  });
  expect(failAgentRun).not.toHaveBeenCalled();
  expect(finalizeAgentRun).toHaveBeenCalledOnce();
  expect(model.doStreamCalls).toHaveLength(2);
  for (const { prompt } of model.doStreamCalls) {
    const input = prompt
      .filter((message) => message.role === "user")
      .flatMap((message) => message.content);
    const files = input.flatMap((part) => (part.type === "file" ? [part.data] : []));
    expect(files).toEqual([
      { type: "url", url: new URL(url) },
      ...bytes.map((data) => ({ type: "data", data })),
    ]);
  }
});

// The classifier is a native model boundary. Inject its structured verdict and
// drive incorrect and corrected native batches through the real runtime.
it.each([
  ["做一张含三步教程的海报", [1], [1, 1, 1]],
  ["做三张独立步骤图", [1, 1, 1], [3]],
  ["A single four-panel storyboard sheet", [1], [4]],
  ["Draw four separate storyboard sheets", [1, 1, 1, 1], [1, 1, 1]],
  ["一张对比前后效果的图", [1], [1, 1]],
  ["Export the before and after as separate illustrations", [1, 1], [1]],
  ["Make a single dust jacket showing all three characters", [1], [3]],
  ["Generate three separate cover images", [1, 1, 1], [1]],
  ["Revise only the chosen invitation", [1], []],
  ["Give me two variants of the chosen invitation", [2], [1]],
] as const)(
  "corrects the proposed count before any image submission for %s",
  async (message, expected, proposed) => {
    const isRevision = message === "Revise only the chosen invitation";
    const batch = (counts: readonly number[], label: string) =>
      counts.flatMap((numberOfImages, index) =>
        call(label + index, "generate_image", {
          prompt: `${label} artwork ${index}`,
          numberOfImages,
          ...(isRevision && { referenceIds: ["invitation"] }),
        }),
      );
    const text = [
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", delta: "<message>Understood.</message>" },
      { type: "text-end", id: "t" },
    ];
    const { params, model, onSuspend } = await fixture(
      [
        ...(isRevision ? [call("read", "read_canvas", {})] : []),
        proposed.length ? batch(proposed, "wrong") : text,
        batch(expected, "correct"),
      ],
      [...expected],
    );
    params.enableCanvasHarness = isRevision;
    params.request.tools = (await buildAgentTools({ includeV2CanvasTools: isRevision })).filter(
      (tool) => tool.name === "generate_image" || (isRevision && tool.name === "read_canvas"),
    );
    if (isRevision)
      params.referenceCatalog = [
        {
          id: "invitation",
          url: publicMediaAssets["/background-remover/portrait-original.webp"].url,
          label: "Invitation",
          source: "attached",
          currentTurn: true,
        },
      ];
    params.userMessage = message;
    params.request.initialMessages = [{ role: "user", content: message }];
    await runMastraAgentRuntime(params);
    expect(onSuspend).not.toHaveBeenCalled();
    expect(failAgentRun).not.toHaveBeenCalled();
    expect(model.doGenerateCalls).toHaveLength(1);
    expect(model.doStreamCalls).toHaveLength(isRevision ? 3 : 2);
    expect(vi.mocked(submitGenerationTask).mock.calls.map(([input]) => input.request)).toEqual(
      expected.map((numberOfImages, index) =>
        expect.objectContaining({
          numberOfImages,
          prompt: expect.stringContaining(`correct artwork ${index}`),
        }),
      ),
    );
    const turnCorrections = vi
      .mocked(persistAgentTurn)
      .mock.calls.map(([turn]) => turn.turnResult.processorCorrections);
    expect(turnCorrections.at(-2)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
    expect(turnCorrections.at(-1)).toEqual(["IMAGE_OUTPUT_COUNT_MISMATCH"]);
  },
);

it.each(["INVALID_IMAGE_PARAMETERS", "INSUFFICIENT_CREDITS"])(
  "only repairs correctable rejected generation siblings (%s)",
  async (code) => {
    const image = (id: string, title: string) =>
      call(id, "generate_image", { prompt: title, artifactIntent: title });
    const { params, model } = await fixture(
      [
        [...image("a", "Coast"), ...image("b", "Forest"), ...image("c", "Hill")],
        [
          ...image("a-again", "Coast"),
          ...image("extra-before", "Extra"),
          ...call("inflated", "generate_image", {
            prompt: "Forest",
            artifactIntent: "Forest",
            numberOfImages: 3,
          }),
          ...image("b-repaired", "Forest"),
          ...image("extra", "Extra"),
        ],
      ],
      [1, 1, 1],
    );
    const { GenerationTaskSubmissionError } = await import(
      "../../lib/generation-task-service-helpers"
    );
    vi.mocked(submitGenerationTask)
      .mockResolvedValueOnce({ id: "a", status: "queued" } as never)
      .mockRejectedValueOnce(
        new GenerationTaskSubmissionError("Rejected before submission", 400, code),
      );
    params.request.tools = (await buildAgentTools()).filter(
      (tool) => tool.name === "generate_image",
    );
    params.userMessage = "Generate three separate landscape prints: coast, forest and hill.";
    params.request.initialMessages = [{ role: "user", content: params.userMessage }];
    await runMastraAgentRuntime(params);
    expect(model.doStreamCalls).toHaveLength(code === "INVALID_IMAGE_PARAMETERS" ? 2 : 1);
    expect(finalizeAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        status: code === "INVALID_IMAGE_PARAMETERS" ? "completed" : "failed",
      }),
    );
    const prompts = vi
      .mocked(submitGenerationTask)
      .mock.calls.map(([input]) => (input.request as { prompt: string }).prompt.split("\n")[0]);
    expect(prompts).toEqual(
      code === "INVALID_IMAGE_PARAMETERS"
        ? ["Coast", "Forest", "Hill", "Forest"]
        : ["Coast", "Forest", "Hill"],
    );
  },
);
