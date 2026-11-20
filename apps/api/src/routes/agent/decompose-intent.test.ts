import { InMemoryStore } from "@mastra/core/storage";
import type { AgentMessageSegment, AgentQuestionPrompt } from "@repo/shared";
import { beforeEach, expect, it, vi } from "vitest";
import {
  answeredDecompositionMode,
  briaDecompositionInformation,
  briaDecompositionQuestion,
  decompositionModeQuestion,
  previousDecompositionForRedo,
  requestsDecompositionRedo,
  resolveDecompositionMode,
  resolveDecompositionProvider,
  shouldRouteDecompositionRequest,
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

it.each([
  ["拆图", undefined],
  ["拆图层", "layers"],
  ["请把它提取成可编辑层", "layers"],
  ["请把这张图拆分成独立的图层", "layers"],
  ["把这张图切成九宫格", "grid"],
  ["九宫格切片", "grid"],
  ["Separate my first uploaded image into editable layers", "layers"],
  ["Please extract the layers", "layers"],
  ["Cut this into a 3x3 grid", "grid"],
  ["拆一张标题为九宫格的海报", undefined],
  ["把海报拆成三张，标题是‘可编辑图层’", undefined],
  ["Split the poster called Separate into editable layers", undefined],
  ["Split the image with the words ‘Cut into a grid’", undefined],
  ["Split this image, but don't turn it into layers", undefined],
  ["Explain the costs of separating into editable layers", undefined],
  ["Split @Separate into editable layers", undefined],
  ["先解释拆成可编辑图层和网格切片的区别", undefined],
])("recognizes the user's requested output in %s", (userMessage, expected) => {
  expect(resolveDecompositionMode({ userMessage })).toBe(expected);
});
it("removes current-turn filenames before checking for permission", () => {
  const ref = {
    id: "ref",
    label: "拆成可编辑图层",
    url: "https://example.org/image.png",
    source: "attached",
    currentTurn: true,
  } as const;
  expect(
    resolveDecompositionMode({ userMessage: "拆图 @拆成可编辑图层", referenceCatalog: [ref] }),
  ).toBeUndefined();
  expect(
    resolveDecompositionMode({
      userMessage: "请把 @拆成可编辑图层 拆成图层",
      referenceCatalog: [ref],
    }),
  ).toBe("layers");
});
it("honors fresh grid, explanatory, and cancelled requests over a prior layers choice", () => {
  const ctx = { userMessage: "拆图", confirmedDecompositionMode: "layers" } as const;
  expect(resolveDecompositionMode({ ...ctx, currentEditRequest: "切成九宫格" })).toBe("grid");
  expect(resolveDecompositionMode({ ...ctx, currentEditRequest: "先解释费用" })).toBeUndefined();
  expect(resolveDecompositionMode({ ...ctx, currentEditRequest: "别拆了" })).toBeUndefined();
});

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
it("accepts the clicked mode of an equivalent action question only for that run and a split request", () => {
  const proposed: Single = {
    kind: "single",
    prompt: "How should I split the image?",
    options: ["Separate into editable layers", "Cut into rectangular tiles"],
  };
  for (const [i, mode] of ["layers", "grid"].entries()) {
    const item = receipt(proposed, proposed.options[i]);
    expect(answeredDecompositionMode([item], "run", { userMessage: "Split this image" })).toBe(
      mode,
    );
    expect(answeredDecompositionMode([item], "another", request)).toBeUndefined();
    expect(
      answeredDecompositionMode([item], "run", {
        userMessage: "Explain the prices for the two options",
      }),
    ).toBeUndefined();
  }
  const informational = { ...proposed, prompt: "你希望我解释哪种拆分方式？" };
  expect(
    answeredDecompositionMode([receipt(informational, proposed.options[0])], "run", request),
  ).toBeUndefined();
  expect(
    answeredDecompositionMode([receipt(prompt, "未提供的选项")], "run", request),
  ).toBeUndefined();
  const preview = {
    ...proposed,
    options: ["Show an editable layers preview", proposed.options[1]],
  };
  expect(
    answeredDecompositionMode([receipt(preview, preview.options[0])], "run", request),
  ).toBeUndefined();
  expect(
    answeredDecompositionMode([receipt(prompt, prompt.options[0])], "run", {
      userMessage: "Design a new poster",
    }),
  ).toBeUndefined();
  const topic = { ...proposed, prompt: "What title should I use for split images?" };
  expect(
    answeredDecompositionMode([receipt(topic, proposed.options[0])], "run", request),
  ).toBeUndefined();
});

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
  function execute(toolCallId: string, resumeData?: string) {
    return tools.decompose_image.execute!({ referenceId: "model-guessed-source" }, {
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
  const text = await h.execute("unexpected-call");
  expect(text).toMatch(/Node Flow.*图片节点.*更多图片工具.*快速拆分/);
  expect(h.finishWithMessage).toHaveBeenCalledWith(text);
  expect(await h.execute("second-call")).toBe(text);
  expect(h.stop).toHaveBeenCalledTimes(1);
  expect(prepareImageEditTarget).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it("answers about methods without entering either tool when the user asked for an explanation", async () => {
  const h = harness("先解释区别，不要执行");
  expect(await h.execute("guess")).toMatch(/可编辑图层.*Node Flow/);
  expect(h.suspend).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it("recognizes a genuine native mode answer even when the original wording is indirect", async () => {
  const answer = prompt.options[0],
    h = harness("这张就照上面说的弄吧", {
      toolCallId: "split-1",
      question: prompt,
      answer,
      stepOffset: 1,
      priorSegments: [receipt(prompt, answer)],
    });
  expect(h.emitCtx.confirmedDecompositionMode).toBeUndefined();
  expect(await h.execute("split-1", answer)).toMatchObject({ answer });
  expect(h.emitCtx.confirmedDecompositionMode).toBe("layers");
});

const priorSplit = [
  { id: "task", type: "image_decompose", status: "succeeded", model: "seedream-5-pro" },
];
const suggestion = "Why not use Bria to extract editable text from the delivery label?";
it.each([
  ["image to layers", "layers", "seedream-5-pro"],
  ["圖片轉圖層", "layers", "seedream-5-pro"],
  ["图片转图层", "layers", "seedream-5-pro"],
  ["Use Bria AD Delayer", "layers", "bria-ad-delayer"],
  ["Use Bria AD Delayer to split poster.png into editable layers.", "layers", "bria-ad-delayer"],
  ["Use Bria AD Delayer for this image. No payment.", undefined, "information"],
  ["Split into editable layers for a free preview.", undefined, "seedream-5-pro"],
  ["Yes, use Bria AD Delayer to split this poster into layers.", "layers", "bria-ad-delayer"],
  ["Yes", undefined, "seedream-5-pro"],
  ["把海报文字变成可编辑文本", "layers", "bria-ad-delayer"],
  ["让这张图的文字可编辑", "layers", "bria-ad-delayer"],
  ["Use Bria AD Delayer.png as the source for a new poster.", undefined, "seedream-5-pro"],
  ["Use Bria AD Delayer for a free preview of the layers.", undefined, "information"],
  ["用 Bria 免费预览图片的拆层效果", undefined, "information"],
  ["Edit the text in this image.", undefined, "seedream-5-pro"],
  ["编辑这张图片里的文字", undefined, "seedream-5-pro"],
  ["Make the text in this image editable.", "layers", "bria-ad-delayer"],
  ["把这张图片里的文字变成可编辑的文字", "layers", "bria-ad-delayer"],
  ["Split the poster into layers. I have heard of Bria AD Delayer.", undefined, "information"],
  ["Separate into layers, ignore Bria AD Delayer.", undefined, "information"],
  ["Split the poster into editable layers using Bria AD Delayer.", "layers", "bria-ad-delayer"],
  ["Separate the poster into layers so I can edit its text.", "layers", "bria-ad-delayer"],
  ["让图片里的文字可编辑", "layers", "bria-ad-delayer"],
  ["我要编辑拆出来的文字", "layers", "bria-ad-delayer"],
  ["請用 Bria AD Delayer 拆分圖層", "layers", "bria-ad-delayer"],
  ["把这张图拆成可编辑文字图层", "layers", "bria-ad-delayer"],
  ["How much does Bria AD Delayer cost?", undefined, "information"],
  ["How much does Bria cost?", undefined, "information"],
  ["Bria 多少钱？", undefined, "information"],
  ["Can you use Bria AD Delayer?", undefined, "information"],
  ["不想执行，先介绍 Bria AD Delayer 的价格", undefined, "information"],
  ["Use Bria AD Delayer to slice this into a grid", "grid", "information"],
  [suggestion, undefined, "information"],
])("selects an execution method only from user intent: %s", (userMessage, mode, provider) => {
  expect(resolveDecompositionMode({ userMessage })).toBe(mode);
  expect(resolveDecompositionProvider({ userMessage })).toBe(provider);
});
it.each([
  "Generate a poster titled Bria",
  "创建名为 Bria 的海报",
  "Who is Bria?",
  "Explain the quote “use Bria AD Delayer”",
  "@Bria AD Delayer.png",
])("leaves unrelated requests with the normal model router: %s", (userMessage) => {
  expect(shouldRouteDecompositionRequest({ userMessage })).toBe(false);
});
it.each([
  suggestion,
  "为什么不用 Bria AD Delayer，这样我就能编辑文字？",
  "為什麼不用 Bria AD Delayer，這樣我就能編輯文字？",
])("asks for a quoted new task when a real earlier attempt exists: %s", async (userMessage) => {
  const ctx = { userMessage, taskSummaries: priorSplit };
  expect(resolveDecompositionProvider(ctx)).toBe("confirmation_required");
  const fixed = briaDecompositionQuestion(ctx);
  expect(fixed.prompt).toContain("40");
  const h = harness(userMessage, undefined, priorSplit);
  await h.execute("split-1");
  expect(h.suspend).toHaveBeenCalledWith(fixed, undefined);
  expect(prepareImageEditTarget).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});
it("preserves the quoted choice on the same run and returns for a separate source-selection step", async () => {
  const fixed = briaDecompositionQuestion({ userMessage: suggestion }),
    answer = fixed.options[0];
  const resume = {
    toolCallId: "split-1",
    question: fixed,
    answer,
    stepOffset: 1,
    priorSegments: [receipt(fixed, answer)],
  };
  const yes = harness(suggestion, resume, priorSplit);
  expect(await yes.execute("split-1", answer)).toMatchObject({ answer });
  expect(resolveDecompositionProvider(yes.emitCtx)).toBe("bria-ad-delayer");
  vi.mocked(prepareImageEditTarget).mockResolvedValue({
    question: { ...imageQuestion, candidates: [...imageQuestion.candidates] },
  });
  await yes.execute("fresh-call");
  expect(yes.suspend).toHaveBeenCalledWith(imageQuestion, undefined);
  expect(prepareToolAction).not.toHaveBeenCalled();
  const foreign = harness(
    suggestion,
    { ...resume, priorSegments: [receipt(fixed, answer, "other-run")] },
    priorSplit,
  );
  await foreign.execute("fresh-call");
  expect(foreign.suspend).toHaveBeenCalledWith(fixed, undefined);
  expect(foreign.emitCtx.confirmedBriaChoice).toBeUndefined();
});
it("normalizes a model's native confirmation to the quoted operation and leaves a decline terminal", async () => {
  const fixed = briaDecompositionQuestion({ userMessage: suggestion }),
    answer = fixed.options[1];
  const h = harness(suggestion, undefined, priorSplit);
  await h.tools.ask_user.execute!(
    { kind: "single", prompt: "Use Bria AD Delayer instead?", options: ["Yes", "No"] },
    { agent: { toolCallId: "split-1", suspend: h.suspend } } as never,
  );
  expect(h.suspend).toHaveBeenCalledWith(fixed, undefined);
  const no = harness(
    suggestion,
    {
      toolCallId: "split-1",
      question: fixed,
      answer,
      stepOffset: 1,
      priorSegments: [receipt(fixed, answer)],
    },
    priorSplit,
  );
  expect(await no.execute("another-call")).toContain("kept");
  expect(await no.execute("another-guess")).toContain("kept");
  expect(no.stop).toHaveBeenCalledTimes(1);
  expect(prepareToolAction).not.toHaveBeenCalled();
});
it("reports the supported price without queueing even if the model guesses the paid tool", async () => {
  const h = harness("What's the price of Bria AD Delayer?", undefined, priorSplit);
  const text = await h.execute("guessed");
  expect(text).toMatch(/supports Bria AD Delayer.*40 credits.*32 credits/);
  expect(h.suspend).not.toHaveBeenCalled();
  expect(prepareImageEditTarget).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});
it("keeps a quote information-only after the latest task was already Bria or the user declined spending", () => {
  expect(
    resolveDecompositionProvider({
      userMessage: suggestion,
      taskSummaries: [{ ...priorSplit[0], model: "bria-ad-delayer" }, ...priorSplit],
    }),
  ).toBe("information");
  expect(
    resolveDecompositionProvider({
      userMessage: `${suggestion}, just asking about the price`,
      taskSummaries: priorSplit,
      confirmedBriaChoice: "apply",
    }),
  ).toBe("information");
});

it("reports the latest actual Agent image generation only for a follow-up about the previous method", () => {
  const task = {
    id: "ordinary",
    type: "image_generate",
    source: "agent",
    status: "succeeded",
    resultCount: 1,
  };
  const ctx = { userMessage: suggestion, taskSummaries: [task, ...priorSplit] };
  expect(resolveDecompositionProvider(ctx)).toBe("information");
  expect(briaDecompositionInformation(ctx)).toContain(
    "an ordinary image without extracting editable text",
  );
  expect(briaDecompositionInformation({ ...ctx, userMessage: "How much is Bria?" })).not.toContain(
    "an ordinary image",
  );
  expect(
    briaDecompositionInformation({ ...ctx, taskSummaries: [{ ...task, source: "ui" }] }),
  ).not.toContain("an ordinary image");
  expect(previousDecompositionForRedo({ ...ctx, confirmedBriaChoice: "apply" })).toBeUndefined();
  expect(
    previousDecompositionForRedo({ userMessage: "Use Bria AD Delayer", taskSummaries: priorSplit }),
  ).toBeUndefined();
  expect(
    previousDecompositionForRedo({
      userMessage: suggestion,
      taskSummaries: priorSplit,
      confirmedBriaChoice: "apply",
    }),
  ).toBe(priorSplit[0]);
});

it("does not offer a paid operation the current runtime cannot submit", async () => {
  const h = harness(suggestion, undefined, priorSplit);
  vi.mocked(briaDecompositionUnavailable).mockReturnValueOnce("Bria is unavailable here.");
  expect(await h.execute("ask")).toBe("Bria is unavailable here.");
  expect(h.suspend).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it.each([
  "Edit the text in this image.",
  "I want to edit the text in this image.",
  "编辑这张图片里的文字",
])(
  "keeps an ordinary content edit on its original route even after a previous split: %s",
  (userMessage) => {
    const ctx = { userMessage, taskSummaries: priorSplit };
    expect(shouldRouteDecompositionRequest(ctx)).toBe(false);
    expect(resolveDecompositionProvider(ctx)).toBe("seedream-5-pro");
  },
);

it.each(["Yes, use Bria instead", "Switch to Bria instead"])(
  "grounds an explicit switch in the preceding source: %s",
  (userMessage) => {
    const ctx = { userMessage, taskSummaries: priorSplit };
    expect(requestsDecompositionRedo(ctx)).toBe(true);
    expect(resolveDecompositionProvider(ctx)).toBe("bria-ad-delayer");
    expect(previousDecompositionForRedo(ctx)).toBe(priorSplit[0]);
  },
);
it.each([
  "Split this into layers but no payment",
  "image to layers, free only",
  "图片转图层，只预览",
])("routes an explicitly no-payment layer request to an explanation: %s", async (userMessage) => {
  expect(shouldRouteDecompositionRequest({ userMessage })).toBe(true);
  expect(resolveDecompositionMode({ userMessage })).toBeUndefined();
  const h = harness(userMessage);
  await h.execute("free-only");
  expect(h.finishWithMessage).toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});

it("requires a source pick for an explicit switch after an unrelated ordinary generation", () => {
  const ctx = {
    userMessage: "Yes, use Bria instead",
    taskSummaries: [{ id: "latest", type: "image_generate", status: "succeeded" }, ...priorSplit],
  };
  expect(resolveDecompositionProvider(ctx)).toBe("bria-ad-delayer");
  expect(requestsDecompositionRedo(ctx)).toBe(true);
  expect(previousDecompositionForRedo(ctx)).toBeUndefined();
  expect(
    previousDecompositionForRedo({ ...ctx, userMessage: "Redo the previous split with Bria." }),
  ).toBe(priorSplit[0]);
});

it("stops subsequent actions after an unavailable native alternative confirmation", async () => {
  const h = harness(suggestion, undefined, priorSplit);
  vi.mocked(briaDecompositionUnavailable).mockReturnValueOnce("Cannot submit here.");
  await h.tools.ask_user.execute!(
    {
      kind: "single",
      prompt: "Try using Bria instead?",
      options: ["Use Bria", "Keep the current result"],
    },
    { agent: { toolCallId: "ask", suspend: h.suspend } } as never,
  );
  expect(await h.execute("fallback")).toBe("Cannot submit here.");
  expect(h.finishWithMessage).toHaveBeenCalledTimes(1);
  expect(h.suspend).not.toHaveBeenCalled();
  expect(prepareToolAction).not.toHaveBeenCalled();
});
