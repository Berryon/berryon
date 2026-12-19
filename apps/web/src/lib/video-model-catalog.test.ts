import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import {
  type CatalogVideoModel,
  createNodeFlowDocument,
  getCatalogVideoModel,
  getVideoModelConfig,
  isAvailableVideoModel,
  nodeFlowDocumentSchema,
  type PricingTariffSnapshot,
  quoteVideoMicroUsd,
  setActivePricingTariffs,
  type VideoModel,
  type VideoModelConfig,
} from "@repo/shared";
import { canvasOptionQuote } from "@/components/canvas/canvas-generation-quote";
import { getNodeFlowVideoPresentation } from "@/components/node-flow/node-flow-video-presentation";
import { clampVideoParamsForModel } from "@/lib/generation-params";
import { getModelDisplayName } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { beginNodeFlowRun, createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { createNodeFlowBatchQueue } from "@/lib/node-flow-batch-queue";
import { planNodeFlowGroupExecution } from "@/lib/node-flow-group-execution";
import { videoModelQuote } from "@/lib/node-flow-model-quote";
import { previewNodeFlowRequest } from "@/lib/node-flow-quote";
import {
  clampNodeFlowVideoSettings,
  getNodeFlowVideoDraftSettings,
  resolveNodeFlowVideoSettings,
  syncNodeFlowVideoEdges,
} from "@/lib/node-flow-video-settings";
import {
  isVideoModelIdAvailable,
  listAvailableVideoModels,
  refreshVideoModelConfig,
  resolveVideoModelConfig,
} from "@/lib/video-model-catalog";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

afterEach(() => {
  setActivePricingTariffs(null);
});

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
  const base: CatalogVideoModel = {
    id: "catalog-seedance-catalog-test",
    name: "Seedance Catalog Test",
    adapter: "apimart-seedance-text-v1",
    upstreamModel: "seedance-catalog-test",
    durations: [4, 5, 6],
    defaultDuration: 5,
    aspectRatios: ["16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 100_000, "720p": 200_000, "1080p": 300_000 },
  };
  const merged = { ...base, ...overrides };
  if (overrides.id !== undefined && overrides.upstreamModel === undefined) {
    merged.upstreamModel = overrides.id.replace(/^catalog-/, "");
  }
  if (overrides.upstreamModel !== undefined && overrides.id === undefined) {
    merged.id = `catalog-${overrides.upstreamModel}` as CatalogVideoModel["id"];
  }
  return merged;
}

test("active catalog entries expose config, defaults, display name and safe icon", () => {
  const entry = catalogEntry({
    defaultDuration: 6,
    defaultResolution: "1080p",
    aspectRatios: ["9:16", "16:9"],
    durations: [4, 6, 8],
  });
  setActivePricingTariffs(snapshot([entry]));

  assert.ok(isAvailableVideoModel(entry.id));
  assert.ok(listAvailableVideoModels().some((model) => model.id === entry.id));
  const config = getVideoModelConfig(entry.id);
  assert.equal(config.name, "Seedance Catalog Test");
  assert.deepEqual(config.supportedDurations, [4, 6, 8]);
  assert.equal(config.defaultDuration, 6);
  assert.deepEqual(config.supportedAspectRatios, ["9:16", "16:9"]);
  assert.deepEqual(config.supportedResolutions, ["480p", "720p", "1080p"]);
  assert.equal(config.supportsAudio, true);
  assert.equal(config.maxReferenceImages, 0);
  assert.equal(getCatalogVideoModel(entry.id)?.upstreamModel, "seedance-catalog-test");

  const clamped = clampVideoParamsForModel(config, {});
  assert.equal(clamped.videoAspectRatio, "9:16");
  assert.equal(clamped.videoDuration, 6);
  assert.equal(clamped.videoResolution, "1080p");

  const expected = quoteVideoMicroUsd({
    modelId: entry.id,
    duration: 6,
    resolution: "1080p",
  }).microUsd;
  assert.equal(canvasOptionQuote(config, {}, []), expected);
  assert.equal(getModelDisplayName(entry.id), "Seedance Catalog Test");
  const icon = getModelIcon(entry.id);
  assert.ok(icon.Color);
  assert.equal(icon.Color, getModelIcon("seedance-2.0").Color);
});

test("same-ID catalog updates refresh defaults, validation and quotes for stale selections", () => {
  const first = catalogEntry({
    durations: [4, 5, 6],
    defaultDuration: 5,
    aspectRatios: ["16:9", "9:16"],
    defaultResolution: "720p",
    rates: { "480p": 100_000, "720p": 200_000 },
  });
  setActivePricingTariffs(snapshot([first], "000001-20261218T120000Z-aaaa1111"));
  const staleConfig: VideoModelConfig = getVideoModelConfig(first.id);
  assert.equal(
    canvasOptionQuote(staleConfig, { videoDuration: 6, videoResolution: "480p" }, []),
    quoteVideoMicroUsd({ modelId: first.id, duration: 6, resolution: "480p" }).microUsd,
  );

  const second = catalogEntry({
    name: "Seedance Catalog Renamed",
    durations: [7, 8],
    defaultDuration: 8,
    aspectRatios: ["21:9", "16:9"],
    defaultResolution: "1080p",
    rates: { "1080p": 400_000 },
  });
  setActivePricingTariffs(snapshot([second], "000002-20261218T130000Z-bbbb2222"));
  const freshConfig = getVideoModelConfig(second.id);
  assert.equal(freshConfig.name, "Seedance Catalog Renamed");
  assert.deepEqual(freshConfig.supportedDurations, [7, 8]);
  assert.deepEqual(freshConfig.supportedResolutions, ["1080p"]);
  assert.equal(refreshVideoModelConfig(staleConfig).name, "Seedance Catalog Renamed");
  const listedUpdate = listAvailableVideoModels().find((model) => model.id === second.id);
  assert.equal(listedUpdate?.name, "Seedance Catalog Renamed");
  assert.deepEqual(listedUpdate?.supportedResolutions, ["1080p"]);

  const expected = quoteVideoMicroUsd({
    modelId: second.id,
    duration: 8,
    resolution: "1080p",
  }).microUsd;
  assert.equal(
    canvasOptionQuote(staleConfig, { videoDuration: 6, videoResolution: "480p" }, []),
    expected,
  );
  const clamped = clampNodeFlowVideoSettings(second.id, {});
  assert.equal(clamped.duration, 8);
  assert.equal(clamped.resolution, "1080p");
  assert.equal(clamped.mode, "text");
  assert.equal(clamped.audio, true);

  const staleDraft = {
    model: second.id,
    mode: "text" as const,
    duration: 6,
    aspectRatio: "16:9" as const,
    resolution: "1080p" as const,
  };
  assert.equal(videoModelQuote(staleDraft, [], []), null);
  assert.throws(() =>
    resolveNodeFlowVideoSettings({ draft: { prompt: "", count: 1, video: staleDraft } }),
  );

  const doc = createNodeFlowDocument();
  const node = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "shot",
      prompt: "Move",
      video: {
        model: second.id,
        mode: "text",
        duration: 8,
        aspectRatio: "16:9",
        resolution: "1080p",
        audio: true,
      },
    },
  );
  doc.nodes.push(node);
  assert.equal(previewNodeFlowRequest(doc, node).microUsd, expected);

  const third = catalogEntry({
    ...second,
    rates: { "1080p": 500_000 },
  });
  setActivePricingTariffs(snapshot([third], "000003-20261218T140000Z-cccc3333"));
  assert.equal(
    previewNodeFlowRequest(doc, node).microUsd,
    quoteVideoMicroUsd({ modelId: third.id, duration: 8, resolution: "1080p" }).microUsd,
  );
});

test("delisted catalog models keep old Flow docs readable/savable and block payment until relisted", () => {
  const entry = catalogEntry();
  setActivePricingTariffs(snapshot([entry], "000001-20261218T120000Z-aaaa1111"));
  const activeConfig = getVideoModelConfig(entry.id);
  const oldConfig = { ...activeConfig } as VideoModelConfig;

  const doc = createNodeFlowDocument();
  const shot = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "shot",
      prompt: "Move the camera",
      video: {
        model: entry.id,
        mode: "text",
        duration: 5,
        aspectRatio: "16:9",
        resolution: "720p",
        audio: true,
      },
    },
  );
  doc.nodes.push(
    shot,
    createNodeFlowNode(
      "text",
      { x: 0, y: 0 },
      { id: "note", title: "Note", text: "Move", prompt: "" },
    ),
  );
  doc.groups = [{ id: "g", title: "Group", nodeIds: ["shot", "note"], color: "blue" }];

  const expected = quoteVideoMicroUsd({
    modelId: entry.id,
    duration: 5,
    resolution: "720p",
  }).microUsd;
  assert.equal(previewNodeFlowRequest(doc, shot).microUsd, expected);
  assert.equal(planNodeFlowGroupExecution(doc, "g")?.totalMicroUsd, expected);
  assert.equal(planNodeFlowGroupExecution(doc, "g")?.canRun, true);
  const queue = createNodeFlowBatchQueue(doc, ["shot"], 0);
  assert.equal(queue.entries.length, 1);
  assert.equal(queue.entries[0]?.approvedMicroUsd, expected);

  const run = createNodeFlowRun(doc, shot.id, PROJECT_ID);
  const docWithRun = beginNodeFlowRun(doc, run);
  assert.equal(nodeFlowDocumentSchema.safeParse(docWithRun).success, true);

  setActivePricingTariffs(snapshot(undefined, "000002-20261218T130000Z-bbbb2222"));
  assert.equal(isVideoModelIdAvailable(entry.id), false);
  assert.equal(isAvailableVideoModel(entry.id), false);
  assert.ok(!listAvailableVideoModels().some((model) => model.id === entry.id));
  const placeholder = getVideoModelConfig(entry.id);
  assert.equal(placeholder.id, entry.id);
  assert.deepEqual(placeholder.supportedDurations, []);
  const config = resolveVideoModelConfig(entry.id);
  assert.equal(config?.id, entry.id);

  assert.equal(nodeFlowDocumentSchema.safeParse(docWithRun).success, true);
  assert.equal(getNodeFlowVideoDraftSettings({ draft: shot.draft }).model, entry.id);
  assert.equal(getNodeFlowVideoPresentation(shot).model, entry.id);
  assert.throws(
    () =>
      resolveNodeFlowVideoSettings({ draft: { prompt: "", count: 1, video: shot.draft.video } }),
    /invalidVideoParameters/,
  );
  assert.throws(() => previewNodeFlowRequest(doc, shot), /invalidVideoParameters/);
  assert.equal(videoModelQuote(shot.draft.video!, [], []), null);
  assert.equal(canvasOptionQuote(oldConfig, { videoDuration: 5 }, []), null);
  const blocked = planNodeFlowGroupExecution(doc, "g");
  assert.equal(blocked?.canRun, false);
  assert.ok(blocked?.reasons.includes("unknownCost"));
  assert.equal(blocked?.steps[0]?.microUsd, null);
  assert.equal(createNodeFlowBatchQueue(doc, ["shot"], 0).entries.length, 0);

  const source = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "clip",
      media: { id: "clip", url: "https://img.berryon.ai/clip.mp4", duration: 4 },
    },
  );
  const withEdge = {
    ...doc,
    nodes: [...doc.nodes, source],
    edges: [{ id: "edge", source: "clip", target: "shot" }],
  };
  const synced = syncNodeFlowVideoEdges(doc, withEdge);
  const syncedShot = synced.nodes.find((node) => node.id === "shot");
  assert.equal(syncedShot?.draft.video?.model, entry.id);
  assert.equal(nodeFlowDocumentSchema.safeParse(synced).success, true);

  const relisted = catalogEntry({
    name: "Seedance Catalog Relisted",
    rates: { "480p": 120_000, "720p": 250_000 },
  });
  setActivePricingTariffs(snapshot([relisted], "000003-20261218T140000Z-cccc3333"));
  assert.equal(isAvailableVideoModel(entry.id), true);
  const listedRelist = listAvailableVideoModels().find((model) => model.id === entry.id);
  assert.equal(listedRelist?.name, "Seedance Catalog Relisted");
  assert.deepEqual(listedRelist?.supportedResolutions, ["480p", "720p"]);
  const relistedQuote = quoteVideoMicroUsd({
    modelId: entry.id,
    duration: 5,
    resolution: "720p",
  }).microUsd;
  assert.equal(previewNodeFlowRequest(doc, shot).microUsd, relistedQuote);
  assert.equal(planNodeFlowGroupExecution(doc, "g")?.canRun, true);
  assert.equal(planNodeFlowGroupExecution(doc, "g")?.totalMicroUsd, relistedQuote);
  assert.equal(
    createNodeFlowBatchQueue(doc, ["shot"], 0).entries[0]?.approvedMicroUsd,
    relistedQuote,
  );
  assert.equal(refreshVideoModelConfig(oldConfig).name, "Seedance Catalog Relisted");
});

test("connecting video or audio edges keeps a text-only catalog model and reports unsupported media", () => {
  const entry = catalogEntry();
  setActivePricingTariffs(snapshot([entry]));
  for (const clipType of ["video", "audio"] as const) {
    const doc = createNodeFlowDocument();
    const shot = createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        prompt: "Move",
        video: {
          model: entry.id,
          mode: "text",
          duration: 5,
          aspectRatio: "16:9",
          resolution: "720p",
          audio: true,
        },
      },
    );
    const clip = createNodeFlowNode(
      clipType,
      { x: 0, y: 0 },
      {
        id: "clip",
        media: {
          id: `clip-${clipType}`,
          url:
            clipType === "video"
              ? "https://img.berryon.ai/clip.mp4"
              : "https://img.berryon.ai/clip.mp3",
          duration: 4,
        },
      },
    );
    doc.nodes = [shot, clip];
    const synced = syncNodeFlowVideoEdges(doc, {
      ...doc,
      edges: [{ id: "edge", source: "clip", target: "shot" }],
    });
    const syncedShot = synced.nodes.find((node) => node.id === "shot");
    assert.equal(syncedShot?.draft.video?.model, entry.id);
    assert.equal(syncedShot?.draft.video?.mode, "text");
    assert.throws(
      () => syncedShot && previewNodeFlowRequest(synced, syncedShot),
      /videoUnsupportedMediaRef/,
    );
  }
});

test("catalog model syntax without an active snapshot stays a non-submittable placeholder", () => {
  const id = "catalog-seedance-missing" as VideoModel;
  assert.equal(isVideoModelIdAvailable(id), false);
  const placeholder = getVideoModelConfig(id);
  assert.equal(placeholder.id, id);
  assert.deepEqual(placeholder.supportedDurations, []);
  setActivePricingTariffs(snapshot(undefined));
  assert.equal(isVideoModelIdAvailable(id), false);
  assert.throws(() => quoteVideoMicroUsd({ modelId: id, duration: 5, resolution: "720p" }));
});
