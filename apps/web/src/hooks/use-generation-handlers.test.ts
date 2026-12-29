import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { isApiKeyError } from "../lib/api-keys";
import { canvasVideoInputs } from "../lib/generation-params";

const source = readFileSync(new URL("./use-generation-handlers.ts", import.meta.url), "utf8");
const hookSource = transformSync(
  source.slice(source.indexOf("export function useGenerationHandlers")).replace("export ", ""),
  { loader: "ts" },
).code;

function setup({
  mode = "image",
  prompt = "draw a forest",
  pending = false,
  userId = "user",
  refs = [] as string[],
  videoInputMode = "reference",
  gate = async (_userId: string) => true,
  mask = (async () => ({})) as () => Promise<unknown>,
  generationParams = {},
  submitError = null as Error | null,
}: {
  mode?: string;
  prompt?: string;
  pending?: boolean;
  userId?: string;
  refs?: string[];
  videoInputMode?: string;
  gate?: (userId: string) => Promise<boolean>;
  mask?: () => Promise<unknown>;
  generationParams?: Record<string, unknown>;
  submitError?: Error | null;
} = {}) {
  const events: string[] = [];
  let draft = prompt;
  const videoCalls: Record<string, unknown>[] = [];
  const inpaintCalls: unknown[][] = [];
  const aiState = {
    projectId: "project",
    inpaintTarget: { shapeId: "shape", imageData: "image" },
    inpaintImage: async (...args: unknown[]) => {
      events.push("inpaint");
      inpaintCalls.push(args);
      return { id: "task" };
    },
    exitInpaintMode: () => events.push("exit-inpaint"),
  };
  const submit = async () => {
    events.push("submit");
    if (submitError) throw submitError;
    return { id: "task" };
  };
  const taskStore = {
    bindTask: () => events.push("bind"),
    setDecomposeContext: () => events.push("set-decompose-context"),
    submitImageTask: submit,
    submitVideoTask: async (request: Record<string, unknown>) => {
      videoCalls.push(request);
      return submit();
    },
  };
  const globals = {
    useEditor: () => ({
      selectNone: () => events.push("select-none"),
      getShape: () => ({ x: 0, y: 0, props: { w: 10, h: 10 }, meta: {} }),
      updateShape: () => events.push("update-shape"),
    }),
    DEFAULT_INPAINT_REMOVAL_PROMPT: "default-removal-prompt",
    DEFAULT_MAX_IMAGE_SIZE: 100,
    enhanceInpaintPrompt: (text: string) => `inpaint:${text}`,
    createInpaintPlaceholder: () => {
      events.push("inpaint-placeholder");
      return "inpaint-shape";
    },
    writeGenerationBinding: (meta: unknown) => meta,
    sanitizeSerializableMeta: (meta: unknown) => meta,
    generateNameFromPrompt: (text: string, fallback: string) => text || fallback,
    useSession: () => ({
      data: userId ? { user: { id: userId } } : null,
      isPending: pending,
    }),
    useTranslation: () => ({ t: (key: string) => key }),
    useAIStore: Object.assign(
      (select?: (store: typeof aiState) => unknown) => (select ? select(aiState) : aiState),
      { getState: () => aiState },
    ),
    useGenerationTaskStore: Object.assign(
      (select: (store: typeof taskStore) => unknown) => select(taskStore),
      { getState: () => taskStore },
    ),
    useRef: (current: unknown) => ({ current }),
    promptFirstPurchase: async (id: string) => {
      events.push(`gate:${id}`);
      return gate(id);
    },
    resolveCanvasManualReferenceUrls: () => refs,
    getCanvasImageRequestContext: () => ({ referenceImages: refs }),
    canvasVideoInputs,
    getVideoInputReferenceLimit: () => 2,
    getGifRequestParams: () => ({}),
    getSelectedImageUrls: () => refs,
    resolveReferenceImageUrls: () => [],
    getPlaceholderDimensions: () => ({ width: 100, height: 100 }),
    getVideoPlaceholderDimensions: () => ({ width: 100, height: 100 }),
    getVideoRequestResolution: () => undefined,
    // The harness stubs imported helpers; only non-MAGI-2 clamping is exercised here.
    clampCanvasVideoAspectRatio: (input: { aspectRatio: string }) => input.aspectRatio,
    getSelectedImageIds: () => [],
    findNonOverlappingPosition: () => ({ x: 0, y: 0 }),
    createPlaceholderShape: () => {
      events.push("placeholder");
      return "shape";
    },
    requestCanvasSave: () => events.push("save"),
    isApiKeyError,
    enhancePrompt: (text: string) => text,
    toast: {
      error: () => events.push("error"),
      info: () => events.push("info"),
      dismiss() {},
    },
    console: { error() {} },
    window: { __exportInpaintMask: mask },
  };
  const hook = runInNewContext(
    `${hookSource}; useGenerationHandlers`,
    globals,
  )({
    selection: { type: "none" },
    prompt,
    setPrompt: (next: string | ((current: string) => string)) => {
      events.push("clear-prompt");
      draft = typeof next === "function" ? next(draft) : next;
    },
    manualRefImages: [],
    generationParams: {
      currentModel: { id: "model", maxReferenceImages: 2 },
      currentVideoModel: { id: "video-model" },
      mediaMode: mode,
      numberOfImages: 1,
      videoInputMode,
      ...generationParams,
    },
  });
  return { hook, events, aiState, inpaintCalls, videoCalls, draft: () => draft };
}

test("first-use image/video prompts preserve drafts and create no tasks or placeholders", async () => {
  for (const mode of ["image", "video"]) {
    const { hook, events } = setup({ mode });
    assert.equal(await hook.handleGenerate(), false);
    assert.deepEqual(events, ["gate:user"]);
  }
});

test("dismissed purchase prompt permits the next explicit image/video request", async () => {
  for (const mode of ["image", "video"]) {
    let firstAttempt = true;
    const { hook, events } = setup({
      mode,
      gate: async () => {
        const intercepted = firstAttempt;
        firstAttempt = false;
        return intercepted;
      },
    });
    assert.equal(await hook.handleGenerate(), false);
    assert.deepEqual(events, ["gate:user"]);
    assert.equal(await hook.handleGenerate(), true);
    assert.deepEqual(events, [
      "gate:user",
      "gate:user",
      "clear-prompt",
      "submit",
      "placeholder",
      "bind",
      "save",
      "select-none",
    ]);
  }
});

test("canvas double clicks share a submission lock while profile verification is pending", async () => {
  let release!: (value: boolean) => void;
  let attempts = 0;
  const { hook, events } = setup({
    gate: async () => {
      if (++attempts > 1) return true;
      return new Promise<boolean>((resolve) => {
        release = resolve;
      });
    },
  });
  const first = hook.handleGenerate();
  assert.equal(await hook.handleGenerate(), false);
  assert.deepEqual(events, ["gate:user"]);
  release(true);
  assert.equal(await first, false);
  assert.equal(await hook.handleGenerate(), false);
});

test("pending identities and invalid inputs do not trigger a purchase dialog", async () => {
  for (const options of [
    { pending: true },
    { userId: "" },
    { prompt: " " },
    { refs: ["one", "two", "three"] },
    { mode: "video", videoInputMode: "start-end" },
  ]) {
    const { hook, events } = setup(options);
    assert.equal(await hook.handleGenerate(), false);
    assert.ok(!events.some((event) => event.startsWith("gate:")));
    assert.ok(!events.includes("clear-prompt"));
  }
});

test("profile errors and project switches stop submissions without consuming drafts", async () => {
  const failed = setup({
    gate: async () => {
      throw new Error("profile unavailable");
    },
  });
  assert.equal(await failed.hook.handleGenerate(), false);
  assert.deepEqual(failed.events, ["gate:user", "error"]);

  const switched = setup({
    gate: async () => {
      switched.aiState.projectId = "other";
      return false;
    },
  });
  assert.equal(await switched.hook.handleGenerate(), false);
  assert.deepEqual(switched.events, ["gate:user"]);
});

test("inpaint first-use prompt preserves its mask and edit mode without uploading", async () => {
  const { hook, events } = setup();
  hook.handleInpaint();
  hook.handleInpaint();
  await new Promise(setImmediate);
  assert.deepEqual(events, ["gate:user"]);
  hook.handleInpaint();
  await new Promise(setImmediate);
  assert.deepEqual(events, ["gate:user", "gate:user"]);
});

test("1-click eraser submits a painted mask with the default removal prompt when the prompt is empty", async () => {
  const { hook, events, inpaintCalls } = setup({ prompt: "  ", gate: async () => false });
  hook.handleInpaint();
  await new Promise(setImmediate);
  assert.deepEqual(events, [
    "gate:user",
    "inpaint",
    "inpaint-placeholder",
    "update-shape",
    "bind",
    "save",
    "clear-prompt",
    "exit-inpaint",
    "select-none",
  ]);
  assert.equal(inpaintCalls[0][2], "inpaint:default-removal-prompt");
});

test("a typed inpaint instruction still wins over the default removal prompt", async () => {
  const { hook, inpaintCalls } = setup({ prompt: " make it a lake ", gate: async () => false });
  hook.handleInpaint();
  await new Promise(setImmediate);
  assert.equal(inpaintCalls[0][2], "inpaint:make it a lake");
});

test("eraser without any painted strokes reports a missing mask and spends nothing", async () => {
  const { hook, events } = setup({ prompt: "", gate: async () => false, mask: async () => null });
  hook.handleInpaint();
  await new Promise(setImmediate);
  assert.deepEqual(events, ["error"]);
});

test("Nano Banana 3 editableSvg submits decompose context instead of regular image binding", async () => {
  const { hook, events } = setup({
    gate: async () => false,
    generationParams: {
      currentModel: { id: "nano-banana-3", name: "Nano Banana 3", maxReferenceImages: 14 },
      editableSvg: true,
      numberOfImages: 4,
    },
  });
  assert.equal(await hook.handleGenerate(), true);
  assert.deepEqual(events, [
    "gate:user",
    "clear-prompt",
    "submit",
    "placeholder",
    "update-shape",
    "set-decompose-context",
    "save",
    "select-none",
  ]);
});

test("design video refuses reference images for a model without reference support", async () => {
  const { hook, events, videoCalls } = setup({
    mode: "video",
    gate: async () => false,
    refs: ["first"],
    videoInputMode: "first-frame",
    generationParams: {
      currentVideoModel: {
        id: "catalog-seedance-text-only",
        maxReferenceImages: 0,
        supportedDurations: [5],
      },
    },
  });
  assert.equal(await hook.handleGenerate(), false);
  assert.deepEqual(events, ["error"]);
  assert.equal(videoCalls.length, 0);
});

test("design video requests distinguish text, frames and reference images", async () => {
  for (const [mode, refs, expected] of [
    ["first-frame", [], {}],
    ["first-frame", ["first"], { videoInputMode: "first-frame", startImage: "first" }],
    [
      "start-end",
      ["first", "last"],
      { videoInputMode: "start-end", startImage: "first", endImage: "last" },
    ],
    ["reference", ["first"], { videoInputMode: "reference", referenceImages: ["first"] }],
  ] as const) {
    const { hook, videoCalls } = setup({
      mode: "video",
      gate: async () => false,
      refs: [...refs],
      videoInputMode: mode,
    });
    assert.equal(await hook.handleGenerate(), true);
    const { videoInputMode, startImage, endImage, referenceImages } = videoCalls[0];
    assert.deepEqual(
      JSON.parse(JSON.stringify({ videoInputMode, startImage, endImage, referenceImages })),
      expected,
    );
  }
});

test("a missing API key keeps the prompt, other failures behave as before", async () => {
  for (const mode of ["image", "video"]) {
    for (const [code, kept] of [
      ["MEDIA_KEY_REQUIRED", "draw a forest"],
      ["SERVICE_UNAVAILABLE", ""],
    ]) {
      const submitError = Object.assign(new Error("rejected"), { code });
      const app = setup({ mode, submitError, gate: async () => false });
      assert.equal(await app.hook.handleGenerate(), false, mode);
      assert.ok(app.events.includes("submit"), mode);
      assert.equal(app.draft(), kept, `${mode} ${code}`);
    }
  }
});
