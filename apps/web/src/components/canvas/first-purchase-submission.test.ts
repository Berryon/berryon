import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import type { ComposerPinAttrs } from "@/stores/use-composer-pins";
import { canClearCapturedDraft } from "./chat-composer-intent";

const sources = {
  composer: [
    "chat-panel-composer.tsx",
    'async (intent: ComposerSubmitIntent = "queue") => {',
    "\n    },\n    [",
  ],
  decompose: [
    "floating-toolbar.tsx",
    "const handleDecompose = async (approvedMicroUsd?: number) => {",
    "\n  const handleCrop",
  ],
  retry: ["chat-panel-content.tsx", "async (content: AgentComposerSegment[]", "\n    },"],
  storyboard: [
    "storyboard-table-floating-bar/video-mode.tsx",
    "const handleGenerateVideo = useCallback(async () => {",
    "\n  }, [",
  ],
} as const;

const submissionCases = [
  { surface: "composer", mode: "agent" },
  { surface: "composer", mode: "generate-image" },
  { surface: "composer", mode: "generate-video" },
  { surface: "decompose" },
  { surface: "retry" },
  { surface: "storyboard" },
] as const;

function setup(
  surface: keyof typeof sources,
  {
    gate = async () => true,
    mode = "agent",
    pending = false,
    pins = [],
    userId = "user",
    unresolved = false,
  }: {
    gate?: () => Promise<boolean>;
    mode?: string;
    pending?: boolean;
    pins?: ComposerPinAttrs[];
    userId?: string;
    unresolved?: boolean;
  } = {},
) {
  const [file, marker, endMarker] = sources[surface];
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const start = source.indexOf(marker);
  assert.ok(start >= 0);
  const body = source.slice(source.indexOf("=> {", start) + 4, source.indexOf(endMarker, start));
  const functionSource = transformSync(
    `async function submit(content, skill) {${body}${surface === "decompose" ? "" : "}"}`,
    { loader: "ts" },
  ).code;
  const events: string[] = [];
  const snapshot = {
    pins,
    content: [{ type: "text", content: "draw a forest" }],
    references: [
      {
        id: "reference-image",
        url: "https://cdn.example.com/reference.png",
        uploadedUrl: "https://cdn.example.com/reference.png",
        label: "Reference",
        pending: false,
        uploadState: "ready",
      },
    ],
    editorJson: { type: "doc" },
  };
  const lock = { current: false };
  const busy = { current: false };
  const draftRevisionRef = { current: 0 };
  const editor = { focus: () => events.push("focus") };
  const send = async () => {
    events.push("submit");
    return true;
  };
  const preflight = async () => {
    events.push("gate");
    return gate();
  };
  const globals = {
    intent: "queue",
    draftRevisionRef,
    captureSequenceRef: { current: 0 },
    canClearCapturedDraft,
    hasUnresolvedAppendInput: () => unresolved,
    submittingRef: lock,
    decomposeSubmittingRef: lock,
    retrySubmittingRef: lock,
    generatingRef: lock,
    isSessionPending: pending,
    session: userId ? { user: { id: userId } } : null,
    promptFirstPurchase: preflight,
    appendCoordinator: {
      items: [],
      submitDraft: async ({ onCaptured }: { onCaptured: () => void }) => {
        if (await preflight()) return;
        onCaptured();
        await send();
      },
    },
    projectId: "project",
    composerDisabled: false,
    isWorking: false,
    isGenerating: false,
    editor,
    canvasEditor: editor,
    editorRef: editor,
    commitCanvasReferences() {},
    composerEditorRef: {
      current: {
        confirmPending: () => snapshot,
        clear: () => {
          draftRevisionRef.current += 1;
          events.push("clear");
        },
        restore: () => events.push("restore"),
      },
    },
    hasComposerContent: () => true,
    extractGenerationPrompt: () => "prompt",
    chatComposerMode: mode,
    chatAutoModel: true,
    chatVideoModels: [],
    unavailableVideoSelection: false,
    hasAvailableVideoModelSelection: () => true,
    directVideoInputMode: "reference",
    referenceLimit: 4,
    setIsSubmitting: (value: boolean) => {
      busy.current = value;
    },
    setIsGenerating: (value: boolean) => {
      busy.current = value;
    },
    resolveSketchComposerReferences: async () => snapshot,
    useAIStore: { getState: () => ({ projectId: "project" }) },
    useAgentStore: {
      getState: () => ({
        activeProjectId: "project",
        getChatGenerationOverrides: () => ({}),
        requestChatScrollToBottom() {},
      }),
    },
    draftStorageKey: "draft",
    window: { localStorage: { setItem() {}, removeItem() {} } },
    setDocument() {},
    EMPTY_DOCUMENT: {},
    setComposerDraft() {},
    captureCanvasSelectionRef: { current: false },
    handleDirectGenerationSend: send,
    sendAgentMessage: send,
    requestChatScrollToBottom() {},
    activeMoodboardId: null,
    readPendingGenerationDraft: () => null,
    discardPendingGenerationDraft() {},
    queryClient: { invalidateQueries() {} },
    agentEventKeys: { detail: () => [] },
    agentMessageKeys: { detail: () => [] },
    getSelectedShape: () => ({ id: "source", type: "image", props: { w: 100, h: 100 } }),
    getSelectedAssetUrl: () => "image-url",
    getSelectedImageMeta: () => ({}),
    runDecompose: send,
    shape: { props: { rows: [], title: "scene", w: 600 }, x: 0, y: 0 },
    buildVideoPrompt: () => "video prompt",
    getVideoPlaceholderDimensions: () => ({ height: 100 }),
    aspectRatio: "16:9",
    model: { id: "model", name: "Model" },
    duration: 5,
    approvedMicroUsd: 123_456,
    quoteUnavailable: false,
    refImages: [],
    createPlaceholderShape: () => {
      events.push("placeholder");
      return "shape";
    },
    selectPollableGenerationTaskIds: () => [],
    useGenerationTaskStore: {
      getState: () => ({
        submitVideoTask: async (_input: unknown, approved: number) => {
          assert.equal(approved, 123_456);
          await send();
          return { id: "task" };
        },
        bindTask: (task: { id: string }, shapeId: string) =>
          events.push(`bind:${task.id}:${shapeId}`),
      }),
    },
    requestCanvasSave: () => events.push("save"),
    removePlaceholderShape: () => events.push("remove"),
    toast: { error: () => events.push("error"), info: () => events.push("info") },
    t: (key: string) => key,
    console: { error() {} },
  };
  const submit = runInNewContext(`${functionSource}; submit`, globals);
  return { invoke: () => submit(snapshot.content), events, lock, busy };
}

test("composer Agent/image/video first-use interception keeps attachments and draft intact", async () => {
  for (const mode of ["agent", "generate-image", "generate-video"]) {
    const { invoke, events, lock, busy } = setup("composer", { mode });
    await invoke();
    assert.deepEqual(events, mode === "agent" ? ["gate", "info"] : ["gate"]);
    assert.equal(lock.current, false);
    assert.equal(busy.current, false);
  }
});

test("direct generation retains a pinned draft before opening purchase or creating a task", async () => {
  const pin: ComposerPinAttrs = {
    pinId: "pin-cup",
    number: 1,
    imageUrl: "https://cdn.berryon.ai/projects/p/images/poster.png",
    shapeId: "shape:poster",
    imageLabel: "Poster",
    x: 0.5,
    y: 0.7,
    note: "Make the cup blue",
  };
  for (const mode of ["generate-image", "generate-video"]) {
    const { invoke, events, lock, busy } = setup("composer", { mode, pins: [pin] });
    await invoke();
    assert.deepEqual(events, ["info"]);
    assert.equal(lock.current, false);
    assert.equal(busy.current, false);
  }
});

test("decompose, retry and storyboard first-use interception has no paid or canvas side effects", async () => {
  for (const surface of ["decompose", "retry", "storyboard"] as const) {
    const { invoke, events, lock, busy } = setup(surface);
    await invoke();
    assert.deepEqual(events, ["gate"]);
    assert.equal(lock.current, false);
    assert.equal(busy.current, false);
  }
});

test("all explicit canvas submissions continue normally when purchase history permits", async () => {
  for (const scenario of submissionCases) {
    const { surface } = scenario;
    const { invoke, events, lock } = setup(surface, { ...scenario, gate: async () => false });
    await invoke();
    assert.equal(events.filter((event) => event === "gate").length, 1);
    assert.equal(events.filter((event) => event === "submit").length, 1, `${surface}: ${events}`);
    if (surface === "storyboard")
      assert.deepEqual(events, ["gate", "submit", "placeholder", "bind:task:shape", "save"]);
    assert.equal(lock.current, false);
  }
});

test("all entrypoints reject unknown identities without classifying them as free", async () => {
  for (const scenario of submissionCases) {
    for (const identity of [{ pending: true }, { userId: "" }]) {
      const { invoke, events } = setup(scenario.surface, { ...scenario, ...identity });
      await invoke();
      assert.deepEqual(events, []);
    }
  }
});

test("profile failures retain drafts and placeholders and release all submission locks", async () => {
  for (const scenario of submissionCases) {
    const { invoke, events, lock, busy } = setup(scenario.surface, {
      ...scenario,
      gate: async () => {
        throw new Error("profile unavailable");
      },
    });
    await invoke();
    assert.deepEqual(events, ["gate", "error"]);
    assert.equal(lock.current, false);
    assert.equal(busy.current, false);
  }
});

test("concurrent clicks cannot bypass a pending first-use purchase check", async () => {
  for (const scenario of submissionCases) {
    let release!: (intercepted: boolean) => void;
    const { invoke, events, lock } = setup(scenario.surface, {
      ...scenario,
      gate: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    const first = invoke();
    await invoke();
    assert.deepEqual(events, ["gate"]);
    release(true);
    await first;
    assert.equal(lock.current, false);
  }
});

test("retrying unresolved append content never opens purchase checks or submits a duplicate", async () => {
  const { invoke, events, lock, busy } = setup("retry", { unresolved: true });
  await invoke();
  assert.deepEqual(events, ["info"]);
  assert.equal(lock.current, false);
  assert.equal(busy.current, false);
});
