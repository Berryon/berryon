import { InMemoryStore } from "@mastra/core/storage";
import type { AgentMessageSegment, AgentQuestionPrompt } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import {
  briaDecompositionQuestion,
  decompositionModeQuestion,
  decompositionOutcome,
} from "./decompose-intent";
import { briaDecompositionUnavailable } from "./decomposition-availability";
import { prepareToolAction } from "./emit-action";
import { prepareImageEditTarget } from "./image-edit-target";
import { buildMastraTools } from "./mastra-tools";
import type { EmitActionContext } from "./tool-execution";

vi.mock("./decomposition-availability", () => ({ briaDecompositionUnavailable: vi.fn() }));
vi.mock("../../db", () => ({
  db: new Proxy(
    {},
    {
      get() {
        throw new Error("Unexpected database access during split mode preflight");
      },
    },
  ),
}));
vi.mock("./image-edit-target", () => ({
  prepareImageEditTarget: vi.fn(),
  isRedoSourceQuestion: vi.fn(() => false),
}));
vi.mock("./emit-action", () => ({ prepareToolAction: vi.fn(), emitPreparedToolAction: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

type Single = Extract<AgentQuestionPrompt, { kind: "single" }>;
const request = { userMessage: "拆图" };
const prompt = decompositionModeQuestion(request);
function receipt(question: Single, answer: string, runId = "run"): AgentMessageSegment {
  return {
    type: "question",
    question: {
      id: "question",
      runId,
      toolCallId: "split-1",
      status: "answered",
      question,
      answer,
    },
  };
}
type Questions = NonNullable<Parameters<typeof buildMastraTools>[0]["questions"]>;
function harness(
  userMessage: string,
  resume?: Questions["resume"],
  taskSummaries?: EmitActionContext["taskSummaries"],
) {
  const suspend = vi.fn(async () => {}),
    finishWithMessage = vi.fn(),
    stop = vi.fn(),
    beforeSuspend = vi.fn();
  const emitCtx: EmitActionContext = {
    runId: "run",
    projectId: "project",
    userId: "user",
    aiService: {} as EmitActionContext["aiService"],
    toolResultTexts: [],
    taskSummaries,
    userMessage,
  };
  const tools = buildMastraTools({
    request: {
      tools: [
        {
          name: "decompose_image",
          description: "Split into editable layers",
          inputSchema: { type: "object" },
        },
      ],
      system: [],
      initialMessages: [],
      disableParallelToolCalls: true,
      maxOutputTokens: 500,
    },
    emitCtx,
    toolRecords: [],
    stream: { writeSSE: vi.fn(), aborted: false },
    stop,
    finishWithMessage,
    clearRequiredTool: vi.fn(),
    clearRequiredObservationTool: vi.fn(),
    observeCanvasImages: vi.fn(),
    beforeSuspend,
    questions: { resume, storage: new InMemoryStore(), onSuspend: vi.fn() },
  });
  function execute(
    toolCallId: string,
    resumeData?: string,
    mode?: "layers" | "editable_text" | "confirm_editable_text" | "grid" | "information",
  ) {
    return tools.decompose_image.execute!({ referenceId: "model-guessed-source", mode }, {
      agent: { toolCallId, resumeData, suspend },
    } as never);
  }
  return { execute, tools, suspend, beforeSuspend, finishWithMessage, stop, emitCtx };
}
const imageQuestion = {
  kind: "image",
  prompt: "Which image?",
  candidates: [{ id: "ref", label: "Poster", url: "https://example.org/image.png" }],
} as const;
it("a guessed source and tool choice first ask for split mode, then an explicit source on a fresh tool call", async () => {
  vi.mocked(prepareImageEditTarget).mockResolvedValue({
    question: { ...imageQuestion, candidates: [...imageQuestion.candidates] },
  });
  const initial = harness("拆图");
  await initial.execute("split-1");
  expect(initial.suspend).toHaveBeenCalledWith(prompt, undefined);
  expect(initial.beforeSuspend).toHaveBeenCalledWith("split-1", prompt);
  const answer = prompt.options[0];
  const resumed = harness("拆图", {
    toolCallId: "split-1",
    question: prompt,
    answer,
    stepOffset: 1,
    priorSegments: [receipt(prompt, answer)],
  });
  expect(await resumed.execute("split-1", answer)).toMatchObject({ answer });
  expect(resumed.suspend).not.toHaveBeenCalled();
  await resumed.execute("split-2");
  expect(resumed.suspend).toHaveBeenCalledWith(imageQuestion, undefined);
  expect(prepareToolAction).not.toHaveBeenCalled();
});
it("an unavailable source asks for the original before asking which split mode to use", async () => {
  const h = harness("拆图");
  vi.mocked(prepareImageEditTarget).mockResolvedValue({ error: "重新附上原图" });
  expect(await h.execute("split-1")).toBe("重新附上原图");
  expect(h.finishWithMessage).toHaveBeenCalledWith("重新附上原图");
  expect(h.suspend).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});
it("a grid choice closes the turn with the actual Node Flow menu even when the model calls decompose again", async () => {
  const answer = prompt.options[1];
  const h = harness("请拆图层", {
    toolCallId: "split-1",
    question: prompt,
    answer,
    stepOffset: 1,
    priorSegments: [receipt(prompt, answer)],
  });
  const text = await h.execute("split-1", answer);
  expect(text).toMatch(/Node Flow.*图片节点.*更多图片工具.*快速拆分/);
  expect(h.finishWithMessage).toHaveBeenCalledWith(text);
  expect(await h.execute("second-call")).toBe(text);
  expect(h.stop).toHaveBeenCalledTimes(1);
  expect(prepareImageEditTarget).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it.each([
  [
    "Keep the lettering editable",
    "Make the words separate text objects",
    "What does editable lettering cost?",
  ],
  ["文字要能继续打字修改", "把字单独拿出来让我改", "把字单独拿出来改要多少钱？"],
])("routes the chosen operation independently of wording: %s", (first, second, question) => {
  for (const userMessage of [first, second]) {
    expect(decompositionOutcome({ userMessage }, { mode: "editable_text" })).toBe(
      "bria-ad-delayer",
    );
    expect(decompositionOutcome({ userMessage }, {})).toBe("mode_required");
  }
  expect(decompositionOutcome({ userMessage: question }, { mode: "information" })).toBe(
    "information",
  );
});
it.each(["apply", "keep", "foreign", "stale quote"])(
  "validates the priced native receipt: %s",
  async (scenario) => {
    const fixed = briaDecompositionQuestion({ userMessage: "Try editable text" });
    const answer = fixed.options[scenario === "keep" ? 1 : 0];
    const question =
      scenario === "stale quote" ? { ...fixed, prompt: `${fixed.prompt} (old price)` } : fixed;
    const h = harness("Try editable text", {
      toolCallId: "split-1",
      question,
      answer,
      stepOffset: 1,
      priorSegments: [receipt(question, answer, scenario === "foreign" ? "other" : "run")],
    });
    await h.execute("split-1", answer, "confirm_editable_text");
    expect(h.emitCtx.confirmedBriaChoice).toBe(
      scenario === "apply" || scenario === "keep" ? scenario : undefined,
    );
    expect(prepareToolAction).not.toHaveBeenCalled();
  },
);
it("offers the current quote only when the provider is available", async () => {
  const h = harness("Try editable text");
  await h.execute("split-1", undefined, "confirm_editable_text");
  expect(h.suspend).toHaveBeenCalledWith(briaDecompositionQuestion(h.emitCtx), undefined);
  vi.mocked(briaDecompositionUnavailable).mockReturnValueOnce("Unavailable");
  await h.execute("split-2", undefined, "confirm_editable_text");
  expect(h.finishWithMessage).toHaveBeenCalledWith("Unavailable");
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it.each([
  [
    "Each cell should be a separate crop",
    "Tile it into even rectangles",
    "Separate the objects drawn inside each cell",
  ],
  ["每一格切成一张图", "按相同大小裁成方块", "把每格里画的物体单独分层"],
])("distinguishes a grid from semantic layers via the chosen mode: %s", (first, second, layers) => {
  for (const userMessage of [first, second])
    expect(decompositionOutcome({ userMessage }, { mode: "grid" })).toBe("grid");
  expect(decompositionOutcome({ userMessage: layers }, { mode: "layers" })).toBe("seedream-5-pro");
  expect(
    decompositionOutcome({ confirmedDecompositionMode: "layers" }, { mode: "editable_text" }),
  ).toBe("confirmation_required");
});
