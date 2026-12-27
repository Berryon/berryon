import "./output-review.test-support";
import { InMemoryStore } from "@mastra/core/storage";
import { MastraLanguageModelV2Mock } from "@mastra/core/test-utils/llm-mock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AgentModelAdapter,
  AgentModelSession,
  AgentModelSessionRequest,
} from "../../lib/agent-model/types";
import { failAgentRun, finalizeAgentRun } from "./agent-run-persistence";
import { runAgentRuntime } from "./agent-runtime";
import { persistAgentTurn } from "./agent-runtime-persistence";
import type { AgentSteeringController, PreparedAgentSteerInput } from "./agent-steering-controller";
import { type EmitActionContext, emitPreparedToolAction, prepareToolAction } from "./emit-action";
import type { MastraAgentLanguageModel } from "./mastra-model";
import { runMastraAgentRuntime } from "./mastra-runtime";
import { recoverMastraRuntimeOutput } from "./mastra-runtime-recovery";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";
import { availableImageReferences, resolveSelectedReferenceImages } from "./prompt-messages";
import { languageRequestedInAnswer } from "./response-language";
import {
  applyPendingSteering,
  prepareSteeringMessages,
  selectLatestCanvasContext,
} from "./runtime-steering";
import { getProductSkillDefinition } from "./skill-registry";
import { buildProductSkillSystemBlock } from "./skill-runtime";

// Runtime imports share DB-aware tool modules; this suite must never execute a DB operation.
vi.mock("../../db", () => ({
  db: new Proxy(
    {},
    {
      get() {
        throw new Error("Unexpected database access in runtime steering unit test");
      },
    },
  ),
  getDb() {
    throw new Error("Unexpected database access in runtime steering unit test");
  },
}));
vi.mock("./emit-action", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./emit-action")>();
  return { ...actual, emitPreparedToolAction: vi.fn(actual.emitPreparedToolAction) };
});
vi.mock("./agent-run-persistence", () => ({
  finalizeAgentRun: vi.fn(async () => ({ status: "finalized", assistantMessageId: "assistant" })),
  failAgentRun: vi.fn(async () => ({ status: "failed" })),
}));
vi.mock("./agent-runtime-persistence", () => ({
  backfillPersistedStepTelemetry: vi.fn(async () => undefined),
  persistAgentTurn: vi.fn(async () => undefined),
  writeAgentEvent: vi.fn(async () => undefined),
}));
vi.mock("./agent-logger", () => ({
  createTurnLog: vi.fn((_session, _turn, data) => data),
  writeSessionLog: vi.fn(),
}));

const identity = { provider: "test", protocol: "openai-chat-completions", model: "test" };
const aiService = {} as EmitActionContext["aiService"];
const referenceUrl = "https://cdn.berryon.ai/steering-reference.png";
function steer(id = "steer-1"): PreparedAgentSteerInput {
  return {
    id,
    clientSubmissionId: id,
    message: "Use this blue reference instead.",
    persistedContent: [
      { type: "text", content: "Use this blue reference instead." },
      {
        type: "references",
        items: [
          {
            id: "composer:image",
            source: "attached",
            mediaType: "image",
            url: referenceUrl,
            label: "Blue image",
          },
        ],
      },
    ],
    canvasContext: {
      shapes: [],
      selectedShapeIds: [],
      viewportBounds: { x: 0, y: 0, w: 1000, h: 1000 },
    },
    referenceImages: [referenceUrl],
  };
}
function controller() {
  const pending: PreparedAgentSteerInput[] = [];
  const api = {
    open: vi.fn(async () => undefined),
    takePending: vi.fn(async () => pending.slice()),
    markApplied: vi.fn(async (ids: string[], stepIndex: number) =>
      ids.map((id) => {
        const index = pending.findIndex((item) => item.id === id);
        const [input] = pending.splice(index, 1);
        return {
          inputId: id,
          clientSubmissionId: input.clientSubmissionId,
          userMessageId: `message-${id}`,
          stepIndex,
          content: input.persistedContent,
          createdAt: new Date().toISOString(),
        };
      }),
    ),
    closeOrDrain: vi.fn(async () => pending.length > 0),
    close: vi.fn(async () => undefined),
  } satisfies AgentSteeringController;
  return { api, pending };
}
function request(): AgentModelSessionRequest {
  return {
    system: [{ text: "Answer the user." }],
    initialMessages: [{ role: "user", content: "Describe the image." }],
    tools: [],
    maxOutputTokens: 1024,
    disableParallelToolCalls: false,
  };
}
function stream() {
  let abort = () => {};
  return {
    aborted: false,
    writeSSE: vi.fn(async (_event: { event: string; data: string }) => undefined),
    onAbort: (callback: () => void) => {
      abort = callback;
    },
    cancel: () => abort(),
  };
}
function modelResponse(
  finishReason = "stop",
  tool?: { toolCallId: string; toolName: string; args: string },
) {
  return {
    stream: new ReadableStream({
      start(controller) {
        for (const part of [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "answer" },
          { type: "text-delta", id: "answer", delta: "<message>Understood.</message>" },
          { type: "text-end", id: "answer" },
          ...(tool
            ? [
                { type: "tool-input-start", id: tool.toolCallId, toolName: tool.toolName },
                { type: "tool-input-delta", id: tool.toolCallId, delta: tool.args },
                { type: "tool-input-end", id: tool.toolCallId },
                {
                  type: "tool-call",
                  toolCallId: tool.toolCallId,
                  toolName: tool.toolName,
                  input: tool.args,
                },
              ]
            : []),
          {
            type: "finish",
            finishReason,
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
          },
        ])
          controller.enqueue(part);
        controller.close();
      },
    }),
  };
}
function legacyAdapter(
  onTurn: (input: Parameters<AgentModelSession["streamTurn"]>[0]) => void,
  finishReason: "stop" | "max_tokens" | "tool_calls" = "stop",
  toolCalls: import("../../lib/agent-model/types").AgentModelToolCall[] = [],
): AgentModelAdapter {
  return {
    identity,
    createSession: vi.fn(() => ({
      streamTurn: (input: Parameters<AgentModelSession["streamTurn"]>[0]) => {
        onTurn(input);
        return {
          async *[Symbol.asyncIterator]() {
            yield { type: "text_delta" as const, text: "<message>Understood.</message>" };
          },
          final: async () => ({
            finishReason,
            toolCalls,
            usage: null,
            requestHash: "test",
            timing: { firstChunkMs: 1, totalMs: 1 },
          }),
        };
      },
    })),
  };
}

beforeEach(() => vi.clearAllMocks());

describe("same-run runtime steering", () => {
  it("continues the legacy final step in the same session and injects image content once", async () => {
    const steering = controller();
    const output = stream();
    const inputs: Parameters<AgentModelSession["streamTurn"]>[0][] = [];
    const adapter = legacyAdapter((input) => {
      inputs.push(input);
      if (inputs.length === 1) steering.pending.push(steer());
    });
    await runAgentRuntime({
      stream: output,
      adapter,
      request: request(),
      runId: "11111111-1111-4111-8111-111111111111",
      projectId: "project",
      userId: "user",
      userMessage: "Describe the image.",
      aiService,
      steering: steering.api,
    });
    expect(adapter.createSession).toHaveBeenCalledTimes(1);
    expect(inputs).toHaveLength(2);
    expect(JSON.stringify(inputs[1].userMessages)).toContain(referenceUrl);
    expect(steering.api.markApplied).toHaveBeenCalledWith(["steer-1"], 1);
    expect(
      output.writeSSE.mock.calls.filter(([event]) => event.event === "run_started"),
    ).toHaveLength(1);
    expect(finalizeAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        runId: "11111111-1111-4111-8111-111111111111",
        status: "completed",
      }),
    );
    expect(failAgentRun).not.toHaveBeenCalled();
  });

  it("continues Mastra after a final text step and retains the steered image and Skill", async () => {
    const steering = controller();
    const oldSkill = getProductSkillDefinition("photo-to-crayon")!;
    const newSkill = getProductSkillDefinition("photo-to-oil-painting")!;
    const initial = request();
    initial.selectedSkill = oldSkill;
    initial.system.push(
      buildProductSkillSystemBlock({
        kind: "explicit",
        confidence: 1,
        skill: oldSkill,
        candidates: [],
      })!,
    );
    const prompts: string[] = [];
    const model = new MastraLanguageModelV2Mock({
      doStream: async (options) => {
        prompts.push(JSON.stringify(options.prompt));
        if (prompts.length === 1) steering.pending.push({ ...steer(), selectedSkill: newSkill });
        return modelResponse();
      },
    });
    Object.defineProperty(model, "supportedUrls", { value: { "image/*": [/^https?:\/\/.*$/] } });
    await runMastraAgentRuntime({
      stream: stream(),
      model: model as unknown as MastraAgentLanguageModel,
      identity,
      request: initial,
      runId: "11111111-1111-4111-8111-111111111111",
      projectId: "project",
      userId: "user",
      userMessage: "Describe the image.",
      aiService,
      steering: steering.api,
    });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain(referenceUrl);
    expect(prompts[1]).toContain("Use this blue reference instead.");
    expect(prompts[1]).not.toContain(JSON.stringify(oldSkill.instructions).slice(1, -1));
    expect(initial.selectedSkill).toEqual(newSkill);
    expect(initial.system.map((block) => block.text).join("\n")).not.toContain(
      oldSkill.instructions,
    );
    expect(initial.initialMessages).toHaveLength(2);
    expect(steering.api.markApplied).toHaveBeenCalledWith(["steer-1"], 1);
    expect(finalizeAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        runId: "11111111-1111-4111-8111-111111111111",
        status: "completed",
      }),
    );
    expect(failAgentRun).not.toHaveBeenCalled();
  });

  it.each(["legacy", "mastra"])(
    "keeps inputs pending when %s reaches its token cap",
    async (engine) => {
      const steering = controller();
      const params = {
        stream: stream(),
        request: request(),
        runId: "11111111-1111-4111-8111-111111111111",
        projectId: "project",
        userId: "user",
        userMessage: "Describe the image.",
        aiService,
        steering: steering.api,
      };
      if (engine === "legacy")
        await runAgentRuntime({
          ...params,
          adapter: legacyAdapter(() => steering.pending.push(steer()), "max_tokens"),
        });
      else {
        const model = new MastraLanguageModelV2Mock({
          doStream: async () => {
            steering.pending.push(steer());
            return modelResponse("length");
          },
        });
        await runMastraAgentRuntime({
          ...params,
          identity,
          model: model as unknown as MastraAgentLanguageModel,
        });
      }
      expect(steering.api.markApplied).not.toHaveBeenCalled();
      expect(steering.pending).toHaveLength(1);
      expect(steering.api.close).toHaveBeenCalled();
      expect(finalizeAgentRun).toHaveBeenCalledWith(
        expect.objectContaining({ status: "limit_reached" }),
      );
    },
  );

  it.each(["legacy", "mastra"])(
    "preserves the tool stop boundary and pending input in %s",
    async (engine) => {
      const steering = controller();
      const initial = request();
      initial.tools = [
        { name: "create_script", description: "Create a script", inputSchema: { type: "object" } },
      ];
      const toolInput = { title: "Note", content: "A note", position: { x: 0, y: 0 } };
      vi.mocked(emitPreparedToolAction).mockImplementationOnce(async (action) => {
        steering.pending.push(steer());
        return { ...action.baseStatus, status: "dispatched" };
      });
      const params = {
        stream: stream(),
        request: initial,
        runId: "11111111-1111-4111-8111-111111111111",
        projectId: "project",
        userId: "user",
        userMessage: "Create a note.",
        aiService,
        steering: steering.api,
      };
      if (engine === "legacy") {
        await runAgentRuntime({
          ...params,
          adapter: legacyAdapter(() => {}, "tool_calls", [
            { toolCallId: "call-1", name: "create_script", input: toolInput },
          ]),
        });
      } else {
        const model = new MastraLanguageModelV2Mock({
          doStream: async () =>
            modelResponse("tool-calls", {
              toolCallId: "call-1",
              toolName: "create_script",
              args: JSON.stringify(toolInput),
            }),
        });
        await runMastraAgentRuntime({
          ...params,
          identity,
          model: model as unknown as MastraAgentLanguageModel,
        });
      }
      expect(emitPreparedToolAction).toHaveBeenCalledOnce();
      expect(steering.api.markApplied).not.toHaveBeenCalled();
      expect(steering.pending).toHaveLength(1);
      expect(steering.api.closeOrDrain).not.toHaveBeenCalled();
    },
  );

  it("clears the stale forced tool when steering asks for explanation instead", async () => {
    const steering = controller();
    const input = steer();
    input.message = "Do not generate. Explain the options instead.";
    input.persistedContent = [{ type: "text", content: input.message }];
    input.referenceImages = [];
    steering.pending.push(input);
    const initial = request();
    initial.requiredToolName = "generate_image";
    initial.tools = [
      { name: "generate_image", description: "Generate", inputSchema: { type: "object" } },
    ];
    const calls: unknown[] = [];
    const model = new MastraLanguageModelV2Mock({
      doStream: async (options) => {
        calls.push(options.toolChoice);
        return modelResponse();
      },
    });
    await runMastraAgentRuntime({
      stream: stream(),
      model: model as unknown as MastraAgentLanguageModel,
      identity,
      request: initial,
      runId: "11111111-1111-4111-8111-111111111111",
      projectId: "project",
      userId: "user",
      userMessage: "Generate an image.",
      aiService,
      steering: steering.api,
    });
    expect(calls).toEqual([{ type: "auto" }]);
    expect(initial.requiredToolName).toBeUndefined();
    expect(emitPreparedToolAction).not.toHaveBeenCalled();
    expect(failAgentRun).not.toHaveBeenCalled();
  });

  it("retains adopted steering in required-tool recovery context", async () => {
    const prompts: string[] = [];
    const model = new MastraLanguageModelV2Mock({
      doStream: async (options) => {
        prompts.push(JSON.stringify(options.prompt));
        return modelResponse();
      },
    });
    const fullOutput = {
      messages: [{ role: "user", content: "Adopted steering: use blue." }],
      steps: [],
      text: "",
      finishReason: "stop",
    } as unknown as Parameters<typeof recoverMastraRuntimeOutput>[0]["fullOutput"];
    await recoverMastraRuntimeOutput({
      model: model as unknown as MastraAgentLanguageModel,
      identity,
      request: request(),
      runId: "11111111-1111-4111-8111-111111111111",
      signal: new AbortController().signal,
      tools: {},
      toolRecords: [],
      iterations: [],
      fullOutput,
      stepResults: [],
      finalText: "",
      finalViolation: "REQUIRED_TOOL_MISSING",
      requiredToolName: "generate_image",
      protocolProcessorInput: { getRequiredToolName: () => undefined, violations: [] },
      stopAfterIteration: () => false,
      firstChunkAt: null,
      previousIterationAt: performance.now(),
    });
    expect(prompts[0]).toContain("Adopted steering: use blue.");
  });

  it.each(["legacy", "mastra"])(
    "keeps the last accepted input pending at the %s step cap",
    async (engine) => {
      const steering = controller();
      let turns = 0;
      const onTurn = () => {
        const input = steer(`steer-${++turns}`);
        input.referenceImages = [];
        input.persistedContent = [{ type: "text", content: input.message }];
        steering.pending.push(input);
      };
      const params = {
        stream: stream(),
        request: request(),
        runId: "11111111-1111-4111-8111-111111111111",
        projectId: "project",
        userId: "user",
        userMessage: "Describe the image.",
        aiService,
        steering: steering.api,
      };
      if (engine === "legacy") await runAgentRuntime({ ...params, adapter: legacyAdapter(onTurn) });
      else {
        const model = new MastraLanguageModelV2Mock({
          doStream: async () => {
            onTurn();
            return modelResponse();
          },
        });
        await runMastraAgentRuntime({
          ...params,
          identity,
          model: model as unknown as MastraAgentLanguageModel,
        });
      }
      expect(turns).toBe(20);
      expect(steering.api.markApplied).toHaveBeenCalledTimes(19);
      expect(steering.pending.map(({ id }) => id)).toEqual(["steer-20"]);
      expect(finalizeAgentRun).toHaveBeenCalledWith(
        expect.objectContaining({ status: "limit_reached" }),
      );
      expect(failAgentRun).not.toHaveBeenCalled();
    },
  );

  it.each(["legacy", "mastra"])(
    "preserves accepted input when %s is cancelled during its current step",
    async (engine) => {
      const steering = controller();
      const output = stream();
      const onTurn = () => {
        steering.pending.push(steer());
        output.cancel();
      };
      const params = {
        stream: output,
        request: request(),
        runId: "11111111-1111-4111-8111-111111111111",
        projectId: "project",
        userId: "user",
        userMessage: "Describe the image.",
        aiService,
        steering: steering.api,
      };
      if (engine === "legacy") await runAgentRuntime({ ...params, adapter: legacyAdapter(onTurn) });
      else {
        const model = new MastraLanguageModelV2Mock({
          doStream: async () => {
            onTurn();
            return modelResponse();
          },
        });
        await runMastraAgentRuntime({
          ...params,
          identity,
          model: model as unknown as MastraAgentLanguageModel,
        });
      }
      expect(steering.api.markApplied).not.toHaveBeenCalled();
      expect(steering.pending).toHaveLength(1);
      expect(steering.api.close).toHaveBeenCalled();
      expect(finalizeAgentRun).toHaveBeenCalledWith(
        expect.objectContaining({ status: "cancelled" }),
      );
    },
  );

  it("fails closed when Mastra swallows a final-step controller failure", async () => {
    const steering = controller();
    steering.api.closeOrDrain.mockRejectedValue(new Error("steering storage unavailable"));
    const model = new MastraLanguageModelV2Mock({ doStream: async () => modelResponse() });
    await runMastraAgentRuntime({
      stream: stream(),
      model: model as unknown as MastraAgentLanguageModel,
      identity,
      request: request(),
      runId: "11111111-1111-4111-8111-111111111111",
      projectId: "project",
      userId: "user",
      userMessage: "Describe the image.",
      aiService,
      steering: steering.api,
    });
    expect(failAgentRun).toHaveBeenCalledOnce();
    expect(persistAgentTurn).toHaveBeenCalledOnce();
    expect(finalizeAgentRun).not.toHaveBeenCalled();
  });
});

describe("steering input boundary", () => {
  it("keeps prior reference IDs usable and namespaces conflicting new attachments", () => {
    const prepared = prepareSteeringMessages(
      "project",
      [steer()],
      [
        {
          id: "composer:image",
          url: "https://cdn.berryon.ai/old.png",
          label: "Old",
          source: "attached",
          currentTurn: true,
        },
      ],
    );
    expect(prepared.referenceCatalog.map(({ id }) => id)).toEqual([
      "composer:image",
      "steer-1:composer:image",
    ]);
    expect(JSON.stringify(prepared.messages)).toContain("steer-1:composer:image");
  });

  it("resolves a text-only steer against current image shapes and preserves conversation aliases", () => {
    const input = steer();
    input.persistedContent = [{ type: "text", content: "Edit the canvas image" }];
    input.message = "Edit the canvas image";
    input.referenceImages = [];
    const image = {
      id: "shape:room",
      type: "image",
      x: 0,
      y: 0,
      w: 200,
      h: 100,
      props: { assetUrl: referenceUrl },
    };
    input.canvasContext.shapes = [image];
    const aliases = [
      {
        id: "composer:room",
        url: referenceUrl,
        label: "Room",
        currentTurn: false,
        source: "attached" as const,
      },
      {
        id: image.id,
        url: "https://img.berryon.ai/old.png",
        label: "Old room",
        currentTurn: false,
        source: "selected_shape" as const,
      },
    ];
    const prepared = prepareSteeringMessages("project", [input], aliases);
    const blocks = prepared.messages.at(-1)?.content;
    expect(blocks).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: expect.stringContaining('id="shape:room"; label="Canvas image"'),
      }),
    );
    expect(blocks).not.toContainEqual(expect.objectContaining({ type: "image" }));
    const available = availableImageReferences({ ...prepared, projectId: "project" });
    expect(resolveSelectedReferenceImages([image.id, "composer:room"], available)).toEqual({
      images: [referenceUrl],
      unknownIds: [],
    });
    expect(resolveSelectedReferenceImages(undefined, available).images).toEqual([]);
  });

  it("adopts a later user snapshot so a newly added shape is usable by model and tools", async () => {
    const steering = controller();
    const input = steer();
    input.canvasContext = {
      ...input.canvasContext,
      snapshotSequence: 3,
      shapes: [{ id: "shape:user-added", type: "text", x: 0, y: 0, w: 100, h: 100 }],
      selectedShapeIds: ["shape:user-added"],
    };
    steering.pending.push(input);
    const ctx: EmitActionContext = {
      aiService,
      runId: "run",
      projectId: "project",
      userId: "user",
      toolResultTexts: [],
      canvasContext: { ...steer().canvasContext, snapshotSequence: 2 },
      canvasShapeIds: new Set(),
    };
    const messages = await applyPendingSteering({
      controller: steering.api,
      request: request(),
      ctx,
      stream: stream(),
      signal: new AbortController().signal,
      stepIndex: 1,
    });
    expect(ctx.canvasContext).toBe(input.canvasContext);
    expect(ctx.canvasShapeIds?.has("shape:user-added")).toBe(true);
    expect(JSON.stringify(messages)).toContain("shape:user-added");
    expect(
      (
        await prepareToolAction(
          {
            name: "move_shape",
            toolUseId: "move-new",
            input: { shapeId: "shape:user-added", x: 20, y: 30 },
          },
          ctx,
        )
      ).success,
    ).toBe(true);
  });

  it("preserves newer acknowledged canvas state in both model input and tool validation", async () => {
    const steering = controller();
    const input = steer();
    input.canvasContext.snapshotSequence = 1;
    steering.pending.push(input);
    const canvasContext = {
      snapshotSequence: 2,
      shapes: [
        {
          id: "shape:new-shape",
          type: "text",
          x: 0,
          y: 0,
          w: 100,
          h: 100,
          props: { content: "Committed definition" },
        },
      ],
      selectedShapeIds: ["shape:new-shape"],
      viewportBounds: { x: 0, y: 0, w: 1000, h: 1000 },
    };
    const ctx: EmitActionContext = {
      aiService,
      runId: "run",
      projectId: "project",
      userId: "user",
      toolResultTexts: [],
      canvasContext,
      canvasShapeIds: new Set(["shape:new-shape"]),
    };
    const messages = await applyPendingSteering({
      controller: steering.api,
      request: request(),
      ctx,
      stream: stream(),
      signal: new AbortController().signal,
      stepIndex: 1,
    });
    expect(ctx.canvasContext).toBe(canvasContext);
    expect(ctx.canvasShapeIds?.has("shape:new-shape")).toBe(true);
    expect(JSON.stringify(messages)).toContain("shape:new-shape");
    expect(JSON.stringify(messages)).not.toContain("[Canvas: empty]");
  });

  it("supports old snapshots without letting an unsequenced snapshot replace ordered state", () => {
    const current = steer().canvasContext;
    const incoming = steer().canvasContext;
    expect(selectLatestCanvasContext(current, incoming)).toBe(incoming);
    expect(
      selectLatestCanvasContext({ ...current, snapshotSequence: 2 }, incoming).snapshotSequence,
    ).toBe(2);
    expect(
      selectLatestCanvasContext(current, { ...incoming, snapshotSequence: 0 }).snapshotSequence,
    ).toBe(0);
    expect(
      selectLatestCanvasContext(
        { ...current, snapshotSequence: 2 },
        { ...incoming, snapshotSequence: 2 },
      ).snapshotSequence,
    ).toBe(2);
  });

  it("does not mark an input applied when stopped while reading it", async () => {
    const steering = controller();
    const abort = new AbortController();
    steering.api.takePending.mockImplementation(async () => {
      abort.abort();
      return [steer()];
    });
    const ctx: EmitActionContext = {
      aiService,
      runId: "run",
      projectId: "project",
      userId: "user",
      toolResultTexts: [],
    };
    expect(
      await applyPendingSteering({
        controller: steering.api,
        request: request(),
        ctx,
        stream: stream(),
        signal: abort.signal,
        stepIndex: 1,
      }),
    ).toEqual([]);
    expect(steering.api.markApplied).not.toHaveBeenCalled();
  });
});

describe("resolved response language at runtime", () => {
  const chinese = { tag: "zh", name: "Chinese", source: "history" as const };
  const german = { tag: "de", name: "German", source: "explicit" as const };
  const run = {
    runId: "11111111-1111-4111-8111-111111111111",
    projectId: "project",
    userId: "user",
    aiService,
  };
  function scriptedAdapter(
    texts: string[],
    inputs: Parameters<AgentModelSession["streamTurn"]>[0][] = [],
  ): AgentModelAdapter {
    const base = legacyAdapter(() => {});
    return {
      ...base,
      createSession: () => ({
        streamTurn: (input) => {
          inputs.push(input);
          const text = texts.shift();
          if (text === undefined) throw new Error("provider connection lost");
          return {
            async *[Symbol.asyncIterator]() {
              if (text) yield { type: "text_delta" as const, text };
            },
            final: async () => ({
              finishReason: "stop" as const,
              toolCalls: [],
              usage: null,
              requestHash: "test",
              timing: { firstChunkMs: 1, totalMs: 1 },
            }),
          };
        },
      }),
    };
  }

  it("restates the language in every legacy correction", async () => {
    const inputs: Parameters<AgentModelSession["streamTurn"]>[0][] = [];
    await runAgentRuntime({
      ...run,
      stream: stream(),
      adapter: scriptedAdapter(["<message>Unclosed", "<message>Gut.</message>"], inputs),
      request: { ...request(), responseLanguage: german },
      userMessage: "ok",
    });
    expect(inputs[1].userMessage).toContain("[Response language: German.");
  });

  it("writes the legacy empty reply and failure in the resolved language", async () => {
    const empty = stream();
    const params = {
      ...run,
      request: { ...request(), responseLanguage: chinese },
      userMessage: "ok",
    };
    await runAgentRuntime({ ...params, stream: empty, adapter: scriptedAdapter([""]) });
    expect(JSON.stringify(empty.writeSSE.mock.calls)).toContain("这次没有生成回复");

    const failed = stream();
    await runAgentRuntime({ ...params, stream: failed, adapter: scriptedAdapter([]) });
    const error = failed.writeSSE.mock.calls.find(([event]) => event.event === "error")?.[0];
    expect(JSON.parse(error!.data).message).toBe("这次没有完成，请重试。");
    expect(failAgentRun).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "provider connection lost",
        assistantSegments: [{ type: "text", content: "这次没有完成，请重试。" }],
      }),
    );
  });

  it("follows the language of a steer but not the text of an inspiration card", () => {
    const input = steer();
    input.referenceImages = [];
    input.persistedContent = [{ type: "text", content: "背景换成深蓝色，标题放大一点" }];
    const language = (message: PreparedAgentSteerInput) =>
      prepareSteeringMessages("project", [message], [], undefined, german).responseLanguage;
    const previous = { ...german, source: "history" as const };
    expect(
      prepareSteeringMessages("project", [input], [], undefined, previous).responseLanguage?.tag,
    ).toBe("zh");
    expect(language(input)).toEqual(german);
    const card = {
      ...input,
      persistedContent: [
        {
          type: "text",
          content: "Make a design plan with the first image",
          inspiration: { kind: "similar", cardId: crypto.randomUUID() },
        },
      ] satisfies PreparedAgentSteerInput["persistedContent"],
    };
    expect(
      prepareSteeringMessages("project", [card], [], undefined, previous).responseLanguage,
    ).toEqual(previous);
  });

  it("keeps the language when an empty reply is retried on a trimmed history", async () => {
    const prompts: string[] = [];
    const model = new MastraLanguageModelV2Mock({
      doStream: async (options) => {
        prompts.push(JSON.stringify(options.prompt));
        return modelResponse();
      },
    });
    await recoverMastraRuntimeOutput({
      model: model as unknown as MastraAgentLanguageModel,
      identity,
      request: { ...request(), responseLanguage: german },
      runId: run.runId,
      signal: new AbortController().signal,
      tools: {},
      toolRecords: [],
      iterations: [],
      fullOutput: {
        messages: [{ role: "user", content: "ok" }],
        steps: [],
        text: "",
        finishReason: "stop",
      } as unknown as Parameters<typeof recoverMastraRuntimeOutput>[0]["fullOutput"],
      stepResults: [],
      finalText: "",
      finalViolation: null,
      protocolProcessorInput: { getRequiredToolName: () => undefined, violations: [] },
      stopAfterIteration: () => false,
      firstChunkAt: null,
      previousIterationAt: performance.now(),
    });
    expect(prompts[0]).toContain("[Response language: German.");
  });

  it("only treats a clear request inside an answer as a language change", () => {
    expect(languageRequestedInAnswer("Navy blue. Please reply in English")?.tag).toBe("en");
    expect(languageRequestedInAnswer("深蓝色，请用中文回答")?.tag).toBe("zh");
    for (const answer of ["English", "in English please", "Just do it", "中文", ["English"]])
      expect(languageRequestedInAnswer(answer)).toBeNull();
  });

  it.each([
    ["深蓝色，请用中文回答", "zh"],
    ["Navy blue for the whole poster", "de"],
  ])("resumes a question answered with %s in %s", async (answer, expected) => {
    const prompts: string[] = [];
    const model = new MastraLanguageModelV2Mock({
      doStream: async (options) => {
        prompts.push(JSON.stringify(options.prompt));
        return prompts.length === 1
          ? modelResponse("tool-calls", {
              toolCallId: "ask-1",
              toolName: "ask_user",
              args: JSON.stringify({ kind: "text", prompt: "Welche Farbe?" }),
            })
          : modelResponse();
      },
    });
    const storage = new InMemoryStore();
    const onSuspend = vi.fn(async (_suspension: unknown) => undefined);
    const initial: AgentModelSessionRequest = { ...request(), responseLanguage: german };
    const params = {
      ...run,
      identity,
      model: model as unknown as MastraAgentLanguageModel,
      request: initial,
      userMessage: "Mach ein Poster.",
    };
    await runMastraAgentRuntime({
      ...params,
      stream: stream(),
      questions: { storage, onSuspend } as RunMastraAgentRuntimeParams["questions"],
    });
    expect(onSuspend).toHaveBeenCalledOnce();
    await runMastraAgentRuntime({
      ...params,
      stream: stream(),
      questions: {
        storage,
        onSuspend,
        resume: {
          toolCallId: "ask-1",
          question: { kind: "text", prompt: "Welche Farbe?" },
          answer,
          stepOffset: 1,
          priorSegments: [],
        },
      } as RunMastraAgentRuntimeParams["questions"],
    });
    expect(failAgentRun).not.toHaveBeenCalled();
    expect(initial.responseLanguage?.tag).toBe(expected);
    expect(prompts.at(-1)!.includes("[Response language: Chinese")).toBe(expected === "zh");
  });
});
