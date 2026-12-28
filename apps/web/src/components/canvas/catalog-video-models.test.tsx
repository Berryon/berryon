import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import {
  type CatalogVideoModel,
  createNodeFlowDocument,
  getVideoModelConfig,
  IMAGE_MODEL_LIST,
  MAX_AGENT_GENERATION_MODEL_PREFERENCES,
  type PricingTariffSnapshot,
  quoteVideoMicroUsd,
  setActivePricingTariffs,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import type { ReactNode } from "react";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, fireEvent, render, renderHook } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { formatCostLabel } = await import("@/lib/billing-display");
const { canvasOptionQuote } = await import("./canvas-generation-quote");
const { ChatModelPreferences } = await import("./chat-model-preferences");
const { ModelOptionList } = await import("./model-select");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useAgentVideoModelCatalogSync } = await import("@/stores/video-model-catalog-sync");
const { NodeFlowVideoControls } = await import("@/components/node-flow/video-controls");
const { NodeFlowBatchQueue } = await import("@/components/node-flow/batch-queue");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { useNodeFlowGroupExecution } = await import(
  "@/pages/node-flow/use-node-flow-group-execution"
);
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { createNodeFlowBatchQueue } = await import("@/lib/node-flow-batch-queue");
const { waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { useChatDirectGenerationSend } = await import("./use-chat-direct-generation-send");
const { serializeComposerDocument } = await import("./chat-composer-document");
const { useGenerationTaskStore } = await import("@/stores/use-generation-task-store");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { canvas: {}, nodeFlow: {}, common: {}, assets: {} } },
});

const originalAgentState = useAgentStore.getState();
const originalTaskState = useGenerationTaskStore.getState();

afterEach(() => {
  cleanup();
  setActivePricingTariffs(null);
  useAgentStore.setState(originalAgentState, true);
  useGenerationTaskStore.setState(originalTaskState, true);
});
after(() => dom.restore());

function snapshot(
  videoModels: CatalogVideoModel[] | undefined,
  revision = "000001-20261218T120000Z-aaaa1111",
): PricingTariffSnapshot {
  return {
    schemaVersion: 1,
    revision,
    updatedAt: "2026-12-18T12:00:00Z",
    profiles: {},
    ...(videoModels !== undefined && { videoModels }),
  };
}

function catalogEntry(overrides: Partial<CatalogVideoModel> = {}): CatalogVideoModel {
  const upstreamModel =
    overrides.upstreamModel ??
    (overrides.id ? overrides.id.replace(/^catalog-/, "") : "seedance-catalog-ui");
  const base: CatalogVideoModel = {
    id: `catalog-${upstreamModel}`,
    name: "Seedance Catalog UI",
    adapter: "apimart-seedance-text-v1",
    upstreamModel,
    durations: [4, 5, 6],
    defaultDuration: 5,
    aspectRatios: ["16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 100_000, "720p": 200_000, "1080p": 300_000 },
  };
  return { ...base, ...overrides, id: `catalog-${overrides.upstreamModel ?? upstreamModel}` };
}

function renderWithI18n(node: ReactNode) {
  return render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);
}

test("Design model menu and Chat preferences follow catalog additions, updates and removal", () => {
  const first = catalogEntry();
  setActivePricingTariffs(snapshot([first]));
  const expectedCurrent = quoteVideoMicroUsd({
    modelId: first.id,
    duration: 6,
    resolution: "1080p",
  }).microUsd;

  const selected: { id: string; name: string; durations: number[] }[] = [];
  const quoteMicroUsd = (model: { id: string }) => {
    const config = getVideoModelConfig(model.id);
    return config
      ? canvasOptionQuote(config, { videoDuration: 6, videoResolution: "1080p" }, [])
      : null;
  };
  const view = renderWithI18n(
    <ModelOptionList
      hideMediaTabs
      mediaMode="video"
      currentModel={IMAGE_MODEL_LIST[0]!}
      currentVideoModel={VIDEO_MODEL_LIST[0]!}
      onModelChange={() => {}}
      onMediaModeChange={() => {}}
      onVideoModelChange={(model) =>
        selected.push({ id: model.id, name: model.name, durations: model.supportedDurations })
      }
      quoteMicroUsd={quoteMicroUsd}
    />,
  );
  const row = view.getByRole("button", { name: "Seedance Catalog UI" });
  assert.match(
    row.textContent ?? "",
    new RegExp(formatCostLabel(expectedCurrent, true).replace("$", "\\$")),
  );
  fireEvent.click(row);
  assert.deepEqual(selected, [{ id: first.id, name: "Seedance Catalog UI", durations: [4, 5, 6] }]);

  const second = catalogEntry({
    name: "Seedance Catalog Updated",
    durations: [7, 8],
    defaultDuration: 7,
    defaultResolution: "1080p",
    rates: { "1080p": 350_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([second], "000002-20261218T130000Z-bbbb2222"));
  });
  const updatedRow = view.getByRole("button", { name: "Seedance Catalog Updated" });
  const updatedExpected = quoteVideoMicroUsd({
    modelId: second.id,
    duration: 7,
    resolution: "1080p",
  }).microUsd;
  assert.match(
    updatedRow.textContent ?? "",
    new RegExp(formatCostLabel(updatedExpected, true).replace("$", "\\$")),
  );
  assert.equal(view.queryByRole("button", { name: "Seedance Catalog UI" }), null);

  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000003-20261218T140000Z-cccc3333"));
  });
  assert.equal(view.queryByRole("button", { name: "Seedance Catalog Updated" }), null);
  view.unmount();

  useAgentStore.setState({
    chatAutoModel: false,
    chatMediaMode: "video",
    chatVideoModel: { ...getVideoModelConfig(VIDEO_MODEL_LIST[0]!.id) },
    chatVideoModels: [{ ...getVideoModelConfig(VIDEO_MODEL_LIST[0]!.id) }],
  });
  const prefs = renderWithI18n(<ChatModelPreferences />);
  fireEvent.click(prefs.getByRole("button", { name: /chat\.modelPreferences/ }));
  assert.equal(prefs.queryByRole("checkbox", { name: "Seedance Catalog Updated" }), null);

  act(() => {
    setActivePricingTariffs(snapshot([second], "000004-20261218T150000Z-dddd4444"));
  });
  const catalogCheckbox = prefs.getByRole("checkbox", { name: "Seedance Catalog Updated" });
  assert.equal(catalogCheckbox.hasAttribute("disabled"), false);
  fireEvent.click(catalogCheckbox);
  assert.ok(
    useAgentStore
      .getState()
      .chatVideoModels.some(
        (model) => model.id === second.id && model.name === "Seedance Catalog Updated",
      ),
  );
  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000005-20261218T160000Z-eeee5555"));
  });
  assert.equal(prefs.queryByRole("checkbox", { name: "Seedance Catalog Updated" }), null);
  assert.ok(useAgentStore.getState().chatVideoModels.some((model) => model.id === second.id));
  act(() => {
    setActivePricingTariffs(snapshot([second], "000006-20261218T170000Z-ffff6666"));
  });
  const relisted = prefs.getByRole("checkbox", { name: "Seedance Catalog Updated" });
  assert.equal(relisted.hasAttribute("checked"), true);
});

test("Chat preferences flags unavailable video selections and recovers when an available model is checked", () => {
  const delisted = catalogEntry({
    upstreamModel: "seedance-delisted-ui",
    name: "Seedance Delisted UI",
  });
  const listed = catalogEntry();
  setActivePricingTariffs(snapshot([listed]));
  const stale = getVideoModelConfig(delisted.id);
  useAgentStore.setState({
    chatAutoModel: false,
    chatMediaMode: "video",
    chatVideoModel: stale,
    chatVideoModels: [stale],
  });

  const prefs = renderWithI18n(<ChatModelPreferences />);
  fireEvent.click(prefs.getByRole("button", { name: /chat\.modelPreferences/ }));
  assert.match(prefs.getByRole("alert").textContent ?? "", /chat\.unavailableVideoModelSelection/);
  let overrides = useAgentStore.getState().getChatGenerationOverrides();
  assert.equal(overrides?.videoModelId, undefined);
  assert.equal(overrides?.videoModelIds, undefined);

  const checkbox = prefs.getByRole("checkbox", { name: listed.name });
  fireEvent.click(checkbox);
  assert.equal(prefs.queryByRole("alert"), null);
  overrides = useAgentStore.getState().getChatGenerationOverrides();
  assert.equal(overrides?.videoModelId, listed.id);
  assert.deepEqual(overrides?.videoModelIds, [listed.id]);
  assert.ok(useAgentStore.getState().chatVideoModels.some((model) => model.id === delisted.id));
});

test("Chat video multi-select stops at the shared agent preference limit", () => {
  const entries = Array.from({ length: MAX_AGENT_GENERATION_MODEL_PREFERENCES + 1 }, (_, index) =>
    catalogEntry({
      upstreamModel: `seedance-cap-${index}`,
      name: `Seedance Cap ${index}`,
    }),
  );
  setActivePricingTariffs(snapshot(entries));
  const models = entries.map((entry) => getVideoModelConfig(entry.id));
  const stale = getVideoModelConfig(
    catalogEntry({ upstreamModel: "seedance-cap-missing", name: "Seedance Cap Missing" }).id,
  );
  useAgentStore.setState({
    chatAutoModel: false,
    chatMediaMode: "video",
    chatVideoModel: models[0]!,
    chatVideoModels: [stale, models[0]!],
  });
  for (const model of models.slice(1)) {
    useAgentStore.getState().setChatVideoModelEnabled(model, true, null);
  }
  const selected = useAgentStore.getState().chatVideoModels;
  assert.equal(
    selected.filter(
      (model) => model.id !== stale.id && entries.some((entry) => entry.id === model.id),
    ).length,
    MAX_AGENT_GENERATION_MODEL_PREFERENCES,
  );
  assert.ok(selected.some((model) => model.id === stale.id));
  assert.ok(!selected.some((model) => model.id === entries.at(-1)!.id));
  assert.equal(
    useAgentStore.getState().getChatGenerationOverrides()?.videoModelIds?.length,
    MAX_AGENT_GENERATION_MODEL_PREFERENCES,
  );
  assert.ok(
    useAgentStore.getState().getChatGenerationOverrides()?.videoModelIds?.includes(stale.id) ===
      false,
  );
});

test("Design direct video send refuses reference images on a text-only catalog model", async () => {
  const entry = catalogEntry();
  setActivePricingTariffs(snapshot([entry], "000001-20261218T120000Z-aaaa1111"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const submitted: unknown[] = [];
  useAgentStore.setState({
    activeProjectId: null,
    chatComposerMode: "generate-video",
    directVideoModel: getVideoModelConfig(entry.id),
    directVideoAspectRatio: "16:9",
    directVideoInputMode: "reference",
    directVideoDuration: 5,
    directVideoResolution: "720p",
    addMessageSegments: () => "user-message",
    requestChatScrollToBottom: () => {},
  });
  useGenerationTaskStore.setState({
    submitVideoTask: async (input) => {
      submitted.push(input);
      return { id: "accepted" } as Awaited<
        ReturnType<ReturnType<typeof useGenerationTaskStore.getState>["submitVideoTask"]>
      >;
    },
  });
  const withReference = serializeComposerDocument({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Animate this" },
          {
            type: "composerReference",
            attrs: { id: "ref-1", url: "https://img.berryon.ai/ref.png" },
          },
        ],
      },
    ],
  });
  const textOnly = serializeComposerDocument({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Animate this" }] }],
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () =>
      useChatDirectGenerationSend({
        projectId: "project-catalog-refs",
        editor: {} as never,
        moodboardId: null,
        references: withReference.references,
        pendingReferences: [],
      }),
    { wrapper },
  );
  assert.equal(await result.current.send(withReference), false);
  assert.equal(submitted.length, 0);
  assert.equal(await result.current.send(textOnly), true);
  assert.equal(submitted.length, 1);
  unmount();
  client.clear();
});

test("Design direct selection re-clamps stored settings on same-ID updates and keeps IDs when unavailable", () => {
  const first = catalogEntry();
  setActivePricingTariffs(snapshot([first], "000001-20261218T120000Z-aaaa1111"));
  const stale = getVideoModelConfig(first.id);
  useAgentStore.setState({
    directVideoModel: stale,
    directVideoAspectRatio: "16:9",
    directVideoDuration: 6,
    directVideoResolution: "480p",
    directVideoInputMode: "first-frame",
    chatVideoModel: stale,
    chatVideoModels: [stale],
  });
  const { unmount } = renderHook(() => useAgentVideoModelCatalogSync());
  assert.equal(useAgentStore.getState().directVideoModel.id, first.id);

  const second = catalogEntry({
    name: "Seedance Direct Updated",
    durations: [7, 8],
    defaultDuration: 8,
    aspectRatios: ["21:9", "9:16"],
    defaultResolution: "1080p",
    rates: { "1080p": 400_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([second], "000002-20261218T130000Z-bbbb2222"));
  });
  const synced = useAgentStore.getState();
  assert.equal(synced.directVideoModel.name, "Seedance Direct Updated");
  assert.equal(synced.directVideoDuration, 8);
  assert.equal(synced.directVideoResolution, "1080p");
  assert.equal(synced.directVideoAspectRatio, "21:9");
  assert.equal(synced.chatVideoModels[0]?.name, "Seedance Direct Updated");

  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000003-20261218T140000Z-cccc3333"));
  });
  assert.equal(useAgentStore.getState().directVideoModel.id, first.id);
  assert.equal(useAgentStore.getState().chatVideoModels[0]?.id, first.id);
  assert.equal(useAgentStore.getState().directVideoDuration, 8);
  assert.equal(useAgentStore.getState().directVideoResolution, "1080p");

  const third = catalogEntry({
    ...second,
    name: "Seedance Direct Relisted",
    rates: { "1080p": 500_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([third], "000004-20261218T150000Z-dddd4444"));
  });
  assert.equal(useAgentStore.getState().directVideoModel.name, "Seedance Direct Relisted");
  assert.equal(useAgentStore.getState().directVideoDuration, 8);
  assert.equal(useAgentStore.getState().directVideoResolution, "1080p");
  unmount();
});

test("Flow video controls update live, quote catalog models and keep old drafts visible without switching", () => {
  const first = catalogEntry({
    defaultDuration: 6,
    defaultResolution: "1080p",
    rates: { "720p": 200_000, "1080p": 300_000 },
  });
  setActivePricingTariffs(snapshot([first], "000001-20261218T120000Z-aaaa1111"));
  const changes: {
    model: string;
    mode: string;
    duration: number;
    resolution?: string;
    aspectRatio: string;
    audio?: boolean;
  }[] = [];
  const view = renderWithI18n(
    <NodeFlowVideoControls
      nodeId="shot"
      settings={{
        model: first.id,
        mode: "text",
        duration: 6,
        aspectRatio: "16:9",
        resolution: "1080p",
        audio: true,
      }}
      mediaInputs={[]}
      assetReferenceUrls={[]}
      inputs={{ images: 0, clips: 0 }}
      disabled={false}
      onChange={(settings) =>
        changes.push({
          model: settings.model,
          mode: settings.mode,
          duration: settings.duration,
          resolution: settings.resolution,
          aspectRatio: settings.aspectRatio,
          audio: settings.audio,
        })
      }
    />,
  );
  const trigger = view.container.querySelector<HTMLButtonElement>(
    '[data-model-picker="video"] button',
  );
  assert.ok(trigger);
  assert.match(trigger.textContent ?? "", /Seedance Catalog UI/);
  fireEvent.click(trigger);
  const firstRow = document.querySelector<HTMLButtonElement>(`[data-model-id="${first.id}"]`);
  assert.ok(firstRow);
  const firstQuote = quoteVideoMicroUsd({
    modelId: first.id,
    duration: 6,
    resolution: "1080p",
  }).microUsd;
  assert.match(
    firstRow.textContent ?? "",
    new RegExp(formatCostLabel(firstQuote, true).replace("$", "\\$")),
  );

  const second = catalogEntry({
    upstreamModel: "seedance-catalog-second",
    name: "Seedance Catalog Second",
    durations: [7, 8],
    defaultDuration: 8,
    aspectRatios: ["9:16", "16:9"],
    defaultResolution: "1080p",
    rates: { "1080p": 420_000 },
  });
  const renamedFirst = catalogEntry({
    ...first,
    name: "Seedance Catalog UI Renamed",
    rates: { "720p": 220_000, "1080p": 330_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([renamedFirst, second], "000002-20261218T130000Z-bbbb2222"));
  });
  assert.match(trigger.textContent ?? "", /Seedance Catalog UI Renamed/);
  const secondRow = document.querySelector<HTMLButtonElement>(`[data-model-id="${second.id}"]`);
  assert.ok(secondRow);
  assert.match(secondRow.textContent ?? "", /\$/);
  fireEvent.click(secondRow);
  assert.equal(changes.length, 1);
  assert.equal(changes[0]?.model, second.id);
  assert.equal(changes[0]?.mode, "text");
  assert.equal(changes[0]?.duration, 7);
  assert.equal(changes[0]?.resolution, "1080p");
  assert.equal(changes[0]?.audio, true);
  view.unmount();

  const oldSettings = {
    model: second.id,
    mode: "text" as const,
    duration: 8,
    aspectRatio: "16:9" as const,
    resolution: "1080p" as const,
    audio: true,
  };
  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000003-20261218T140000Z-cccc3333"));
  });
  const oldChanges = 0;
  let changeCount = oldChanges;
  const oldView = renderWithI18n(
    <NodeFlowVideoControls
      nodeId="shot"
      settings={oldSettings}
      mediaInputs={[]}
      assetReferenceUrls={[]}
      inputs={{ images: 0, clips: 0 }}
      disabled={false}
      onChange={() => {
        changeCount += 1;
      }}
    />,
  );
  const oldTrigger = oldView.container.querySelector<HTMLButtonElement>(
    '[data-model-picker="video"] button',
  );
  assert.ok(oldTrigger);
  assert.equal(changeCount, 0);
  const paramsTrigger = oldView.container.querySelector<HTMLButtonElement>(
    "[data-video-params-trigger]",
  );
  assert.ok(paramsTrigger);
  assert.equal(paramsTrigger.hasAttribute("disabled"), true);
  fireEvent.click(oldTrigger);
  assert.equal(oldView.queryByRole("button", { name: "Seedance Catalog UI Renamed" }), null);
  assert.equal(oldView.queryByRole("button", { name: "Seedance Catalog Second" }), null);

  act(() => {
    setActivePricingTariffs(snapshot([second], "000004-20261218T150000Z-dddd4444"));
  });
  assert.match(oldTrigger.textContent ?? "", /Seedance Catalog Second/);
  assert.equal(paramsTrigger.hasAttribute("disabled"), false);
  assert.equal(changeCount, 0);
});

test("Design direct send quotes fresh catalog rates, re-clamps same-ID updates and blocks delisted models", async () => {
  const first = catalogEntry({
    durations: [4, 5, 6],
    defaultDuration: 5,
    defaultResolution: "720p",
    rates: { "720p": 200_000 },
  });
  setActivePricingTariffs(snapshot([first], "000001-20261218T120000Z-aaaa1111"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const submitted: {
    model: string;
    duration: number;
    resolution?: string;
    approved?: number;
  }[] = [];
  useAgentStore.setState({
    activeProjectId: null,
    chatComposerMode: "generate-video",
    directVideoModel: getVideoModelConfig(first.id),
    directVideoAspectRatio: "16:9",
    directVideoInputMode: "first-frame",
    directVideoDuration: 6,
    directVideoResolution: "720p",
    addMessageSegments: () => "user-message",
    requestChatScrollToBottom: () => {},
  });
  useGenerationTaskStore.setState({
    submitVideoTask: async (input, approved) => {
      submitted.push({
        model: input.model,
        duration: input.duration,
        resolution: input.resolution,
        approved,
      });
      return { id: "accepted" } as Awaited<
        ReturnType<ReturnType<typeof useGenerationTaskStore.getState>["submitVideoTask"]>
      >;
    },
  });
  const composerSnapshot = serializeComposerDocument({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Move the camera" }] }],
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () =>
      useChatDirectGenerationSend({
        projectId: "project-catalog",
        editor: {} as never,
        moodboardId: null,
        references: [],
        pendingReferences: [],
      }),
    { wrapper },
  );
  assert.equal(
    result.current.approvedMicroUsd,
    quoteVideoMicroUsd({ modelId: first.id, duration: 6, resolution: "720p" }).microUsd,
  );
  assert.equal(result.current.quoteUnavailable, false);

  const second = catalogEntry({
    durations: [7, 8],
    defaultDuration: 8,
    defaultResolution: "1080p",
    rates: { "1080p": 400_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([second], "000002-20261218T130000Z-bbbb2222"));
  });
  const secondQuote = quoteVideoMicroUsd({
    modelId: second.id,
    duration: 8,
    resolution: "1080p",
  }).microUsd;
  assert.equal(result.current.approvedMicroUsd, secondQuote);
  assert.equal(
    result.current.quoteMicroUsd({
      ...getVideoModelConfig(second.id),
    }),
    secondQuote,
  );
  assert.equal(await result.current.send(composerSnapshot), true);
  assert.deepEqual(submitted, [
    { model: second.id, duration: 8, resolution: "1080p", approved: secondQuote },
  ]);

  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000003-20261218T140000Z-cccc3333"));
  });
  assert.equal(result.current.approvedMicroUsd, undefined);
  assert.equal(result.current.quoteUnavailable, true);
  assert.equal(result.current.quoteMicroUsd(getVideoModelConfig(first.id)), null);
  assert.equal(await result.current.send(composerSnapshot), false);
  assert.equal(submitted.length, 1);
  assert.equal(useAgentStore.getState().directVideoModel.id, first.id);

  const relisted = catalogEntry({
    ...second,
    rates: { "1080p": 500_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([relisted], "000004-20261218T150000Z-dddd4444"));
  });
  const relistedQuote = quoteVideoMicroUsd({
    modelId: relisted.id,
    duration: 8,
    resolution: "1080p",
  }).microUsd;
  assert.equal(result.current.approvedMicroUsd, relistedQuote);
  assert.equal(result.current.quoteUnavailable, false);
  assert.equal(await result.current.send(composerSnapshot), true);
  assert.equal(submitted.length, 2);
  assert.equal(submitted[1]?.approved, relistedQuote);
  unmount();
  client.clear();
});

test("Flow group preflight re-plans on catalog refresh and blocks delisted selections", () => {
  const first = catalogEntry({
    defaultDuration: 6,
    defaultResolution: "720p",
    rates: { "720p": 200_000 },
  });
  setActivePricingTariffs(snapshot([first], "000001-20261218T120000Z-aaaa1111"));
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        title: "Shot",
        prompt: "Move",
        video: {
          model: first.id,
          mode: "text",
          duration: 6,
          aspectRatio: "16:9",
          resolution: "720p",
        },
      },
    ),
    createNodeFlowNode(
      "text",
      { x: 0, y: 0 },
      { id: "note", title: "Note", text: "x", prompt: "" },
    ),
  );
  doc.groups = [{ id: "g", title: "Group", nodeIds: ["shot", "note"], color: "blue" }];
  const flow = {
    document: doc,
    readDocument: () => doc,
    run: async () => ({ status: "submitted" as const }),
    cancel: async () => "cancelled" as const,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    </QueryClientProvider>
  );
  const { result, unmount } = renderHook(
    () =>
      useNodeFlowGroupExecution({
        flow: flow as never,
        groupId: "g",
        availableMicroUsd: 10_000_000,
      }),
    { wrapper },
  );
  assert.equal(result.current.plan?.canRun, true);
  assert.equal(
    result.current.plan?.totalMicroUsd,
    quoteVideoMicroUsd({ modelId: first.id, duration: 6, resolution: "720p" }).microUsd,
  );

  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000002-20261218T130000Z-bbbb2222"));
  });
  assert.equal(result.current.plan?.canRun, false);
  assert.ok(result.current.plan?.reasons.includes("unknownCost"));

  const relisted = catalogEntry({
    defaultDuration: 6,
    defaultResolution: "720p",
    rates: { "720p": 260_000 },
  });
  act(() => {
    setActivePricingTariffs(snapshot([relisted], "000003-20261218T140000Z-cccc3333"));
  });
  assert.equal(result.current.plan?.canRun, true);
  assert.equal(
    result.current.plan?.totalMicroUsd,
    quoteVideoMicroUsd({ modelId: relisted.id, duration: 6, resolution: "720p" }).microUsd,
  );
  unmount();
  client.clear();
});

test("Flow batch queue refuses a persisted queued shot after its catalog model is delisted", async () => {
  const entry = catalogEntry({
    defaultDuration: 6,
    defaultResolution: "720p",
    rates: { "720p": 200_000 },
  });
  setActivePricingTariffs(snapshot([entry], "000001-20261218T120000Z-aaaa1111"));
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        title: "Shot",
        prompt: "Move",
        video: {
          model: entry.id,
          mode: "text",
          duration: 6,
          aspectRatio: "16:9",
          resolution: "720p",
        },
      },
    ),
  );
  const key = "node-flow-batch-queue:v2:catalog-delist";
  const queue = createNodeFlowBatchQueue(doc, ["shot"], Date.now());
  window.localStorage.setItem(key, JSON.stringify(queue));
  act(() => {
    setActivePricingTariffs(snapshot(undefined, "000002-20261218T130000Z-bbbb2222"));
  });
  const submissions: string[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DialogsProvider>
        <NodeFlowBatchQueue
          container={document.body}
          document={doc}
          readDocument={() => doc}
          projectId="catalog-delist"
          open
          runNode={async (nodeId) => {
            submissions.push(nodeId);
          }}
        />
      </DialogsProvider>
    </I18nextProvider>,
  );
  try {
    await waitFor(() => {
      const stored = JSON.parse(window.localStorage.getItem(key) ?? "{}") as {
        entries?: { status?: string }[];
      };
      assert.equal(stored.entries?.[0]?.status, "failed");
    });
    assert.deepEqual(submissions, []);
  } finally {
    view.unmount();
    window.localStorage.removeItem(key);
  }
});
