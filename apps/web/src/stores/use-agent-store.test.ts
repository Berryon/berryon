import assert from "node:assert/strict";
import test from "node:test";
import { type AgentEvent, agentGenerationOverridesSchema, getVideoModelConfig } from "@repo/shared";
import { writeDirectGenerationPreferences } from "./agent-direct-generation-preferences";
import { writeAgentModelPreferences } from "./agent-model-preferences";
import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, IMAGE_MODELS } from "./ai-store-constants";
import {
  AGENT_PANEL_DEFAULT_WIDTH,
  AGENT_PANEL_MAX_WIDTH,
  AGENT_PANEL_MIN_WIDTH,
  clampAgentPanelWidth,
  type SelectedShapeInfo,
  useAgentStore,
} from "./use-agent-store";

const baseEvent = {
  id: "event-1",
  runId: "run-1",
  createdAt: "2026-05-29T10:00:00.000Z",
};
const TEST_PROJECT_ID = "project-test";

function resetAgentStore(): void {
  useAgentStore.setState({
    isOpen: false,
    isWorking: false,
    activeRunId: null,
    agentEventsByRunId: {},
    chatHistory: [],
    composerDraft: "",
    selectedSkillId: null,
    chatScrollRequest: 0,
    activeProjectId: TEST_PROJECT_ID,
    activeRequestId: null,
    lastExecutedActions: [],
    abortController: null,
    agentPanelWidth: AGENT_PANEL_DEFAULT_WIDTH,
    chatAutoModel: true,
    chatImageModel: DEFAULT_MODEL,
    chatVideoModel: DEFAULT_VIDEO_MODEL,
    chatImageModels: [DEFAULT_MODEL],
    chatVideoModels: [DEFAULT_VIDEO_MODEL],
  });
}

test("selection info only notifies for semantic changes including item order", () => {
  useAgentStore.setState({ selectedShapeInfo: null });
  let notifications = 0;
  const unsubscribe = useAgentStore.subscribe(() => notifications++);
  const update = useAgentStore.getState().setSelectedShapeInfo;
  const original: SelectedShapeInfo = {
    count: 2,
    items: [
      { id: "image", type: "image", label: "Image", thumbnailUrl: "image.jpg" },
      { id: "video", type: "video", label: "Video", thumbnailUrl: "video.mp4" },
    ],
  };
  try {
    for (let index = 0; index < 120; index++) update(null);
    assert.equal(notifications, 0);
    update(original);
    const current = useAgentStore.getState();
    for (let index = 0; index < 120; index++)
      update({ count: original.count, items: original.items.map((item) => ({ ...item })) });
    assert.equal(notifications, 1);
    assert.equal(useAgentStore.getState(), current);
    assert.equal(useAgentStore.getState().selectedShapeInfo, original);
    const changes: SelectedShapeInfo[] = [
      { ...original, count: 3 },
      { ...original, items: [...original.items].reverse() },
      { ...original, items: original.items.slice(0, 1) },
      ...["id", "type", "label", "thumbnailUrl"].map((field) => ({
        ...original,
        items: original.items.map((item, index) =>
          index === 0 ? { ...item, [field]: "changed" } : item,
        ),
      })),
    ];
    for (const info of changes) {
      update(original);
      const before: number = notifications;
      update(info);
      assert.equal(notifications, before + 1);
    }
    update(null);
    const before: number = notifications;
    update(null);
    assert.equal(notifications, before);
  } finally {
    unsubscribe();
    useAgentStore.setState({ selectedShapeInfo: null });
  }
});

test("useAgentStore clamps the resizable agent panel width", () => {
  resetAgentStore();

  assert.equal(useAgentStore.getState().agentPanelWidth, AGENT_PANEL_DEFAULT_WIDTH);
  assert.equal(clampAgentPanelWidth(100), AGENT_PANEL_MIN_WIDTH);
  assert.equal(clampAgentPanelWidth(900, 1600), AGENT_PANEL_MAX_WIDTH);
  assert.equal(clampAgentPanelWidth(900, 862), 542);
  assert.equal(clampAgentPanelWidth(400, 280), 280);

  useAgentStore.getState().setAgentPanelWidth(900);
  assert.equal(useAgentStore.getState().agentPanelWidth, AGENT_PANEL_MAX_WIDTH);
});

test("useAgentStore increments the chat scroll request on demand", () => {
  resetAgentStore();

  const initial = useAgentStore.getState().chatScrollRequest;
  useAgentStore.getState().requestChatScrollToBottom();
  assert.equal(useAgentStore.getState().chatScrollRequest, initial + 1);
});

test("useAgentStore removes only the failed optimistic message", () => {
  resetAgentStore();
  const firstId = useAgentStore.getState().addMessage("user", "First");
  const failedId = useAgentStore.getState().addMessage("user", "Failed");
  useAgentStore.getState().removeMessage(failedId);
  const remainingIds = useAgentStore.getState().chatHistory.map((message) => message.id);
  assert.deepEqual(remainingIds, [firstId]);
});

test("useAgentStore hydrates persisted messages with stable ids and timestamps", () => {
  resetAgentStore();

  useAgentStore.getState().hydrateMessages(TEST_PROJECT_ID, [
    {
      id: "db-message-1",
      role: "user",
      content: [{ type: "text", content: "Hello" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      id: "db-message-2",
      role: "assistant",
      content: [{ type: "text", content: "Hi" }],
      createdAt: "2026-01-01T00:01:00.000Z",
    },
  ]);

  const state = useAgentStore.getState();
  assert.deepEqual(
    state.chatHistory.map((message) => message.id),
    ["db-message-1", "db-message-2"],
  );
  assert.equal(state.chatHistory[0]!.timestamp, Date.parse("2026-01-01T00:00:00.000Z"));
  assert.equal(state.chatHistory[0]!.segments[0]!.type, "text");
});

test("useAgentStore merges paged messages chronologically without duplicating ids", () => {
  resetAgentStore();
  useAgentStore.getState().hydrateMessages(TEST_PROJECT_ID, [
    {
      id: "db-message-2",
      role: "user",
      content: [{ type: "text", content: "Second" }],
      createdAt: "2026-01-01T00:01:00.000Z",
    },
    {
      id: "db-message-3",
      role: "assistant",
      content: [{ type: "text", content: "Third" }],
      createdAt: "2026-01-01T00:02:00.000Z",
    },
  ]);

  useAgentStore.getState().prependOlderMessages(TEST_PROJECT_ID, [
    {
      id: "direct-generation-message",
      role: "user",
      content: [{ type: "text", content: "First" }],
      createdAt: "2026-01-01T00:01:30.000Z",
    },
    {
      id: "db-message-2",
      role: "user",
      content: [{ type: "text", content: "Duplicate" }],
      createdAt: "2026-01-01T00:01:00.000Z",
    },
  ]);

  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((message) => message.id),
    ["db-message-2", "direct-generation-message", "db-message-3"],
  );
});

test("useAgentStore appends newer messages without duplicating ids", () => {
  resetAgentStore();
  useAgentStore.getState().hydrateMessages(TEST_PROJECT_ID, [
    {
      id: "db-message-1",
      role: "user",
      content: [{ type: "text", content: "First" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ]);

  useAgentStore.getState().appendNewerMessages(TEST_PROJECT_ID, [
    {
      id: "db-message-2",
      role: "assistant",
      content: [{ type: "text", content: "Second" }],
      createdAt: "2026-01-01T00:01:00.000Z",
    },
    {
      id: "db-message-1",
      role: "user",
      content: [{ type: "text", content: "Duplicate" }],
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ]);

  assert.deepEqual(
    useAgentStore.getState().chatHistory.map((message) => message.id),
    ["db-message-1", "db-message-2"],
  );
});

test("useAgentStore appends agent events by run without mutating chat history", () => {
  resetAgentStore();
  const event: AgentEvent = {
    ...baseEvent,
    type: "media_result",
    payload: {
      mediaType: "image",
      url: "https://cdn.berryon.ai/result.webp",
      taskId: "task-1",
    },
  };

  useAgentStore.getState().appendAgentEvent(event);

  const state = useAgentStore.getState();
  assert.equal(state.activeRunId, "run-1");
  assert.deepEqual(state.agentEventsByRunId["run-1"], [event]);
  assert.deepEqual(state.chatHistory, []);
});

test("useAgentStore updates an existing event inside its run bucket", () => {
  resetAgentStore();
  const pendingEvent: AgentEvent = {
    ...baseEvent,
    type: "tool_status",
    payload: {
      toolName: "generate_image",
      status: "pending",
      taskId: "task-1",
    },
  };
  const successEvent: AgentEvent = {
    ...pendingEvent,
    payload: {
      ...pendingEvent.payload,
      status: "success",
    },
  };

  useAgentStore.getState().appendAgentEvent(pendingEvent);
  useAgentStore.getState().updateAgentEvent(successEvent);

  assert.deepEqual(useAgentStore.getState().agentEventsByRunId["run-1"], [successEvent]);
});

test("useAgentStore hydrates persisted agent events by run", () => {
  resetAgentStore();
  const firstRunEvent: AgentEvent = {
    ...baseEvent,
    type: "text_segment",
    payload: { role: "user", text: "First run" },
  };
  const secondRunEvent: AgentEvent = {
    ...baseEvent,
    id: "event-2",
    runId: "run-2",
    type: "text_segment",
    payload: { role: "assistant", text: "Latest run" },
  };

  const resumedEvent: AgentEvent = { ...firstRunEvent, id: "event-3" };
  useAgentStore
    .getState()
    .hydrateAgentEvents(TEST_PROJECT_ID, [firstRunEvent, secondRunEvent, resumedEvent]);

  const state = useAgentStore.getState();
  assert.equal(state.activeRunId, firstRunEvent.runId);
  assert.deepEqual(state.agentEventsByRunId, {
    "run-1": [firstRunEvent, resumedEvent],
    "run-2": [secondRunEvent],
  });
  useAgentStore.getState().hydrateAgentEvents(TEST_PROJECT_ID, []);
  assert.equal(useAgentStore.getState().activeRunId, null);
  assert.deepEqual(useAgentStore.getState().agentEventsByRunId, {});
});

test("useAgentStore clearHistory removes hydrated runtime events", () => {
  resetAgentStore();
  const event: AgentEvent = {
    ...baseEvent,
    type: "suggestion",
    payload: {
      text: "Try another composition.",
    },
  };

  useAgentStore.getState().addMessage("assistant", "Try another composition.");
  useAgentStore.getState().hydrateAgentEvents(TEST_PROJECT_ID, [event]);
  useAgentStore.getState().clearHistory();

  const state = useAgentStore.getState();
  assert.deepEqual(state.chatHistory, []);
  assert.equal(state.activeRunId, null);
  assert.deepEqual(state.agentEventsByRunId, {});
});

test("useAgentStore tracks the selected Product Skill for the next chat turn", () => {
  resetAgentStore();

  useAgentStore.getState().setSelectedSkillId("photo-to-crayon");
  assert.equal(useAgentStore.getState().selectedSkillId, "photo-to-crayon");

  useAgentStore.getState().setSelectedSkillId("ascii-art-generator");
  assert.equal(useAgentStore.getState().selectedSkillId, null);
});

test("useAgentStore fills the composer draft without adding a chat message", () => {
  resetAgentStore();

  const prompt = "Create a premium campaign visual.";
  useAgentStore.getState().setComposerDraft(prompt);

  const state = useAgentStore.getState();
  assert.equal(state.composerDraft, prompt);
  assert.deepEqual(state.chatHistory, []);
});

test("useAgentStore interrupt aborts the current request and leaves idle state", () => {
  resetAgentStore();
  const abortController = new AbortController();

  useAgentStore.setState({ abortController, isWorking: true });
  useAgentStore.getState().interrupt();

  assert.equal(abortController.signal.aborted, true);
  assert.equal(useAgentStore.getState().abortController, null);
  assert.equal(useAgentStore.getState().isWorking, false);
});

test("useAgentStore closePanel keeps the current request running", () => {
  resetAgentStore();
  const abortController = new AbortController();

  useAgentStore.setState({ isOpen: true, abortController, isWorking: true });
  useAgentStore.getState().closePanel();

  const state = useAgentStore.getState();
  assert.equal(state.isOpen, false);
  assert.equal(state.isWorking, true);
  assert.equal(state.abortController, abortController);
  assert.equal(abortController.signal.aborted, false);
});

test("useAgentStore seeds one model when Auto turns off and never unchecks the last one", () => {
  resetAgentStore();
  const [firstImageModel, secondImageModel] = IMAGE_MODELS;
  assert.ok(firstImageModel && secondImageModel);

  // Auto on: individual edits are ignored and Auto stays on.
  useAgentStore.getState().setChatImageModelEnabled(secondImageModel, true, null);
  let state = useAgentStore.getState();
  assert.equal(state.chatAutoModel, true);
  assert.equal(state.getChatGenerationOverrides(), undefined);

  // Auto off: exactly the current model is checked.
  state.setChatAutoModel(false, null);
  state = useAgentStore.getState();
  assert.equal(state.chatAutoModel, false);
  assert.equal(state.chatImageModels.length, 1);
  const seeded = state.chatImageModels[0];
  assert.ok(seeded);

  // The last checked model cannot be unchecked and Auto does not flip back on.
  state.setChatImageModelEnabled(seeded, false, null);
  state = useAgentStore.getState();
  assert.equal(state.chatAutoModel, false);
  assert.deepEqual(
    state.chatImageModels.map((model) => model.id),
    [seeded.id],
  );

  // Checking another model allows unchecking the first.
  const other = seeded.id === secondImageModel.id ? firstImageModel : secondImageModel;
  state.setChatImageModelEnabled(other, true, null);
  state = useAgentStore.getState();
  assert.deepEqual(state.getChatGenerationOverrides()?.imageModelIds, [seeded.id, other.id]);
  state.setChatImageModelEnabled(seeded, false, null);
  assert.deepEqual(useAgentStore.getState().getChatGenerationOverrides()?.imageModelIds, [
    other.id,
  ]);

  useAgentStore.getState().setChatAutoModel(true, null);
  assert.equal(useAgentStore.getState().getChatGenerationOverrides(), undefined);
});

test("useAgentStore filters unavailable video overrides, preserves them, and recovers on selection", () => {
  resetAgentStore();
  const unavailableId = "catalog-seedance-missing-store";
  const stale = getVideoModelConfig(unavailableId);
  assert.ok(stale);
  const available = getVideoModelConfig(DEFAULT_VIDEO_MODEL.id);
  assert.ok(available);
  useAgentStore.setState({
    chatAutoModel: false,
    chatVideoModel: available,
    chatVideoModels: [stale],
  });

  let overrides = useAgentStore.getState().getChatGenerationOverrides();
  assert.equal(overrides?.videoModelId, undefined);
  assert.equal(overrides?.videoModelIds, undefined);
  assert.equal(agentGenerationOverridesSchema.safeParse(overrides).success, true);

  useAgentStore.getState().setChatVideoModelEnabled(available, true, null);
  overrides = useAgentStore.getState().getChatGenerationOverrides();
  assert.equal(overrides?.videoModelId, available.id);
  assert.deepEqual(overrides?.videoModelIds, [available.id]);
  assert.equal(agentGenerationOverridesSchema.safeParse(overrides).success, true);
  assert.ok(useAgentStore.getState().chatVideoModels.some((model) => model.id === unavailableId));

  useAgentStore.setState({
    chatVideoModels: [stale, available],
    chatVideoModel: stale,
  });
  overrides = useAgentStore.getState().getChatGenerationOverrides();
  assert.equal(overrides?.videoModelId, available.id);
  assert.deepEqual(overrides?.videoModelIds, [available.id]);
});

test("useAgentStore caps image multi-select at the shared agent preference limit", () => {
  resetAgentStore();
  const [first, ...rest] = IMAGE_MODELS;
  assert.ok(first);
  assert.ok(rest.length >= 15);
  useAgentStore.setState({ chatAutoModel: false, chatImageModels: [first] });
  for (const model of rest) {
    useAgentStore.getState().setChatImageModelEnabled(model, true, null);
    if (useAgentStore.getState().chatImageModels.length === 16) break;
  }
  assert.equal(useAgentStore.getState().chatImageModels.length, 16);
  const next = IMAGE_MODELS.find(
    (model) => !useAgentStore.getState().chatImageModels.some((item) => item.id === model.id),
  );
  assert.ok(next);
  useAgentStore.getState().setChatImageModelEnabled(next, true, null);
  assert.equal(useAgentStore.getState().chatImageModels.length, 16);
  assert.ok(!useAgentStore.getState().chatImageModels.some((model) => model.id === next.id));
});

test("useAgentStore keeps generation task state inside the assistant message that submitted it", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "我来生成一张图。");

  const store = useAgentStore.getState() as unknown as {
    addGenerationTaskToLastAssistant?: (segment: {
      taskId: string;
      mediaType: "image" | "video";
      status: "queued";
      prompt: string;
      aspectRatio: string;
    }) => void;
    updateGenerationTaskByTaskId?: (
      taskId: string,
      updates: {
        status: "succeeded";
        results: Array<{ mediaId: string; url: string; mediaType: "image" }>;
      },
    ) => boolean;
  };

  assert.equal(typeof store.addGenerationTaskToLastAssistant, "function");
  assert.equal(typeof store.updateGenerationTaskByTaskId, "function");

  store.addGenerationTaskToLastAssistant?.({
    taskId: "task-1",
    mediaType: "image",
    status: "queued",
    prompt: "Premium sunscreen bottle on a sunlit beach",
    aspectRatio: "1:1",
  });
  const didUpdate = store.updateGenerationTaskByTaskId?.("task-1", {
    status: "succeeded",
    results: [
      {
        mediaId: "11111111-1111-4111-8111-111111111111",
        url: "https://cdn.berryon.ai/result.webp",
        mediaType: "image",
      },
    ],
  });

  assert.equal(didUpdate, true);
  const assistantMessage = useAgentStore.getState().chatHistory[0];
  assert.deepEqual(assistantMessage.segments, [
    { type: "text", content: "我来生成一张图。" },
    {
      type: "generation_task",
      taskId: "task-1",
      mediaType: "image",
      status: "succeeded",
      prompt: "Premium sunscreen bottle on a sunlit beach",
      aspectRatio: "1:1",
      results: [
        {
          mediaId: "11111111-1111-4111-8111-111111111111",
          url: "https://cdn.berryon.ai/result.webp",
          mediaType: "image",
        },
      ],
    },
  ]);
});

test("useAgentStore hydrates per-project agent model preferences", () => {
  resetAgentStore();
  const secondImageModel = IMAGE_MODELS[1];
  assert.ok(secondImageModel);

  // Expose a window shim so the storage modules can persist in Node.
  const windowShim = globalThis as typeof globalThis & { localStorage?: Storage };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(windowShim, "localStorage");
  const storage: {
    values: Map<string, string>;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  } = {
    values: new Map<string, string>(),
    getItem(key: string) {
      return this.values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      this.values.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
  Object.defineProperty(windowShim, "localStorage", { configurable: true, value: storage });
  try {
    // Persist preferences for a project through the storage module.
    writeAgentModelPreferences("project-hydrate", {
      mediaMode: "video",
      autoModel: false,
      imageModelIds: [secondImageModel.id],
      videoModelIds: [useAgentStore.getState().chatVideoModel.id],
    });

    useAgentStore.getState().hydrateAgentModelPreferences("project-hydrate");
    const state = useAgentStore.getState();
    assert.equal(state.chatMediaMode, "video");
    assert.equal(state.chatAutoModel, false);
    assert.deepEqual(
      state.chatImageModels.map((model) => model.id),
      [secondImageModel.id],
    );
    assert.equal(state.getChatGenerationOverrides()?.imageModelIds?.[0], secondImageModel.id);
  } finally {
    if (originalStorage) Object.defineProperty(windowShim, "localStorage", originalStorage);
    else
      Object.defineProperty(windowShim, "localStorage", { configurable: true, value: undefined });
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Object.defineProperty(globalThis, "window", { configurable: true, value: undefined });
  }
});

test("useAgentStore hydrates per-project direct generation preferences", () => {
  resetAgentStore();
  const secondImageModel = IMAGE_MODELS[1];
  assert.ok(secondImageModel);

  const windowShim = globalThis as typeof globalThis & { localStorage?: Storage };
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const originalStorage = Object.getOwnPropertyDescriptor(windowShim, "localStorage");
  const storage: {
    values: Map<string, string>;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  } = {
    values: new Map<string, string>(),
    getItem(key: string) {
      return this.values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      this.values.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: globalThis });
  Object.defineProperty(windowShim, "localStorage", { configurable: true, value: storage });
  try {
    writeDirectGenerationPreferences("project-direct", {
      image: {
        modelId: secondImageModel.id,
        aspectRatio: "16:9",
        imageSize: "1K",
        numberOfImages: 1,
        quality: undefined,
        width: undefined,
        height: undefined,
        midjourneyOptions: { hd: false, raw: false, referenceStrength: 0.5 },
      },
      video: {
        modelId: useAgentStore.getState().directVideoModel.id,
        videoAspectRatio: "9:16",
        videoDuration: 5,
        videoResolution: undefined,
      },
    });

    useAgentStore.getState().hydrateDirectGenerationPreferences("project-direct");
    const state = useAgentStore.getState();
    assert.equal(state.directImageModel.id, secondImageModel.id);
    assert.equal(state.directImageAspectRatio, "16:9");
    assert.equal(state.directVideoAspectRatio, "9:16");
  } finally {
    if (originalStorage) Object.defineProperty(windowShim, "localStorage", originalStorage);
    else
      Object.defineProperty(windowShim, "localStorage", { configurable: true, value: undefined });
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Object.defineProperty(globalThis, "window", { configurable: true, value: undefined });
  }
});

test("canvas onboarding waits for the current project's history, including an empty result", () => {
  resetAgentStore();
  const store = useAgentStore.getState();
  store.clearHistory();
  assert.equal(useAgentStore.getState().historyHydratedProjectId, null);
  store.hydrateMessages("stale-project", []);
  assert.equal(useAgentStore.getState().historyHydratedProjectId, null);
  store.hydrateMessages(TEST_PROJECT_ID, []);
  assert.equal(useAgentStore.getState().historyHydratedProjectId, TEST_PROJECT_ID);
  store.setActiveProject("another-project");
  assert.equal(useAgentStore.getState().historyHydratedProjectId, null);
});

test("useAgentStore stores, updates, and clears errorCode on generation_task segments", () => {
  resetAgentStore();
  useAgentStore.getState().addMessage("assistant", "Working on it.");
  useAgentStore.getState().addGenerationTaskToLastAssistant({
    taskId: "task-err-1",
    mediaType: "image",
    status: "queued",
  });

  useAgentStore.getState().updateGenerationTaskByTaskId("task-err-1", {
    status: "failed",
    errorCode: "PROVIDER_CONTENT_POLICY",
    error: "Declined by content review",
  });
  let segment = useAgentStore.getState().chatHistory[0]?.segments[1];
  assert.equal(segment?.type, "generation_task");
  if (segment?.type === "generation_task") {
    assert.equal(segment.errorCode, "PROVIDER_CONTENT_POLICY");
    assert.equal(segment.error, "Declined by content review");
  }

  useAgentStore.getState().updateGenerationTaskByTaskId("task-err-1", {
    status: "succeeded",
    results: [],
    error: undefined,
    errorCode: undefined,
  });
  segment = useAgentStore.getState().chatHistory[0]?.segments[1];
  if (segment?.type === "generation_task") {
    assert.equal(segment.errorCode, undefined);
    assert.equal(segment.error, undefined);
  }
});

test("canvas references wait for the composer, drain once and cannot cross projects", () => {
  resetAgentStore();
  const agent = useAgentStore.getState();
  agent.requestComposerReference("shape:a");
  agent.requestComposerReference("shape:a");
  agent.requestComposerReference("shape:b");
  assert.equal(useAgentStore.getState().isOpen, true);
  assert.deepEqual(agent.takeComposerReferences(), ["shape:a", "shape:b"]);
  assert.deepEqual(agent.takeComposerReferences(), []);
  agent.requestComposerReference("shape:c");
  agent.setActiveProject("another-project");
  assert.deepEqual(agent.takeComposerReferences(), []);
  resetAgentStore();
});

test("a new exchange keeps its order when history arrives, whatever the clocks say", () => {
  const store = useAgentStore.getState();
  const startExchange = () => {
    store.clearHistory();
    store.setActiveProject("ordered", "user");
    store.beginRequest("ordered", "request", new AbortController());
    const sent = store.addMessageSegments("user", [{ type: "text", content: "Make a film" }]);
    store.addMessage("assistant", "Working on it");
    store.setActiveRunId("run");
    return sent;
  };
  const texts = () =>
    useAgentStore
      .getState()
      .chatHistory.map(({ segments }) => (segments[0]?.type === "text" ? segments[0].content : ""));
  const row = (id: string, role: string, content: string, at: number, run?: string) => ({
    id,
    role,
    content: [{ type: "text" as const, content }],
    createdAt: new Date(at).toISOString(),
    ...(run && { run: { runId: run, status: "completed" as const } }),
  });

  for (let attempt = 0; attempt < 25; attempt++) {
    startExchange();
    store.hydrateMessages("ordered", [], "user");
    assert.deepEqual(texts(), ["Make a film", "Working on it"]);
  }

  for (const skew of [-600_000, 600_000]) {
    const sent = startExchange();
    const serverNow = Date.now() + skew;
    const saved = row("server-user", "user", "Make a film", serverNow);
    store.confirmMessage(sent, "server-user");
    store.hydrateMessages("ordered", [saved], "user");
    assert.deepEqual(texts(), ["Make a film", "Working on it"]);
    store.finishRequest("request");
    store.hydrateMessages(
      "ordered",
      [saved, row("server-reply", "assistant", "Done", serverNow + 5_000, "run")],
      "user",
    );
    assert.deepEqual(texts(), ["Make a film", "Done"]);
  }
  store.setActiveProject(null);
});
