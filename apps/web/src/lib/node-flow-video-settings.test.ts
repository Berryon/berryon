import assert from "node:assert/strict";
import test from "node:test";
import {
  generateVideoSchema,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  nodeFlowNodeSchema,
  quoteVideoMicroUsd,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import {
  clampNodeFlowVideoSettings,
  DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
  getNodeFlowVideoDraftSettings,
  getNodeFlowVideoModes,
  resolveNodeFlowVideoGeneration,
  resolveNodeFlowVideoSettings,
  validateNodeFlowVideoInputCount,
} from "./node-flow-video-settings.ts";

const projectId = "00000000-0000-4000-8000-000000000001";
const node = (video?: NodeFlowVideoDraft): NodeFlowNode => ({
  id: "video",
  type: "video",
  title: "Video",
  position: { x: 0, y: 0 },
  media: null,
  origin: null,
  draft: { prompt: "Move slowly", count: 1, ...(video && { video }) },
});
const inputs = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    nodeId: `source-${index}`,
    media: { id: `image-${index}`, url: `https://img.berryon.ai/${index}.png` },
  }));

test("legacy drafts compile to the unchanged first-frame contract", () => {
  const { input } = resolveNodeFlowVideoGeneration(node(), inputs(1));
  assert.deepEqual(input, {
    model: "veo-3.1-fast-generate-preview",
    duration: 4,
    aspectRatio: "16:9",
    videoInputMode: "first-frame",
    startImage: inputs(1)[0].media.url,
  });
  const settings = getNodeFlowVideoDraftSettings(node());
  settings.duration = 8;
  assert.equal(DEFAULT_NODE_FLOW_VIDEO_SETTINGS.duration, 4);
});

test("all registered models compile every legal duration, ratio, resolution, and mode", () => {
  assert.equal(VIDEO_MODEL_LIST.length, 14);
  for (const model of VIDEO_MODEL_LIST) {
    const base = clampNodeFlowVideoSettings(model.id, {});
    for (const duration of model.supportedDurations)
      resolveNodeFlowVideoGeneration(node({ ...base, duration, mode: "text" }), []);
    for (const aspectRatio of model.supportedAspectRatios)
      resolveNodeFlowVideoGeneration(node({ ...base, aspectRatio, mode: "text" }), []);
    for (const resolution of model.supportedResolutions ?? [undefined])
      resolveNodeFlowVideoGeneration(node({ ...base, resolution, mode: "text" }), []);
    for (const mode of getNodeFlowVideoModes(model.id)) {
      const count = {
        text: 0,
        "first-frame": 1,
        "start-end": 2,
        reference: model.maxReferenceImages ?? 1,
      }[mode];
      const { input } = resolveNodeFlowVideoGeneration(node({ ...base, mode }), inputs(count));
      assert.equal(
        generateVideoSchema.safeParse({ ...input, projectId, prompt: "Move" }).success,
        true,
      );
      assert.equal("mode" in input, false);
      if (mode === "text") assert.equal("videoInputMode" in input, false);
    }
  }
});

test("start-end compiles a prefilled first frame to the first-frame provider contract", () => {
  const settings = clampNodeFlowVideoSettings("seedance-2.0", { mode: "start-end" });
  const [first, end] = inputs(2);
  const one = resolveNodeFlowVideoGeneration(node(settings), [first]).input;
  assert.deepEqual(one, {
    model: "seedance-2.0",
    duration: 4,
    aspectRatio: "16:9",
    resolution: "720p",
    audio: true,
    videoInputMode: "first-frame",
    startImage: first.media.url,
  });
  assert.equal("endImage" in one, false);
  assert.equal(generateVideoSchema.safeParse({ projectId, prompt: "Move", ...one }).success, true);
  const two = resolveNodeFlowVideoGeneration(node(settings), [first, end]).input;
  assert.equal(two.videoInputMode, "start-end");
  assert.equal(two.startImage, first.media.url);
  assert.equal(two.endImage, end.media.url);
  const reversed = resolveNodeFlowVideoGeneration(node(settings), [end, first]).input;
  assert.equal(reversed.videoInputMode, "start-end");
  assert.equal(reversed.startImage, end.media.url);
  assert.equal(reversed.endImage, first.media.url);
  assert.equal(generateVideoSchema.safeParse({ projectId, prompt: "Move", ...two }).success, true);
});

test("audio defaults, clamps, and resolves only for capable models", () => {
  const capable: NodeFlowVideoDraft = {
    model: "seedance-2.0",
    mode: "text",
    duration: 4,
    aspectRatio: "16:9",
  };
  assert.equal(getNodeFlowVideoDraftSettings(node(capable)).audio, true);
  assert.equal(getNodeFlowVideoDraftSettings(node({ ...capable, audio: false })).audio, false);
  assert.equal("audio" in getNodeFlowVideoDraftSettings(node()), false);
  assert.equal(clampNodeFlowVideoSettings("seedance-2.0", {}).audio, true);
  assert.equal(clampNodeFlowVideoSettings("seedance-2.0", { audio: false }).audio, false);
  assert.equal("audio" in clampNodeFlowVideoSettings("veo-3.1-fast-generate-preview", {}), false);
  assert.equal(
    "audio" in clampNodeFlowVideoSettings("veo-3.1-fast-generate-preview", { audio: false }),
    false,
  );
  const switched = clampNodeFlowVideoSettings(
    "seedance-2.5",
    clampNodeFlowVideoSettings("seedance-2.0", { mode: "reference", audio: false }),
  );
  assert.equal(switched.audio, false);
  assert.equal(resolveNodeFlowVideoSettings(node(capable)).audio, true);
  assert.equal(resolveNodeFlowVideoSettings(node({ ...capable, audio: false })).audio, false);
  assert.equal("audio" in resolveNodeFlowVideoSettings(node()), false);
  assert.equal(
    "audio" in
      resolveNodeFlowVideoSettings(
        node({ ...DEFAULT_NODE_FLOW_VIDEO_SETTINGS, mode: "text", audio: true }),
      ),
    false,
  );
  const invalid = { ...capable, audio: "on" as unknown as boolean };
  assert.throws(() => resolveNodeFlowVideoSettings(node(invalid)), /invalidVideoParameters/);
});

test("generation carries audio only for capable models and the shared schema accepts it", () => {
  const text = clampNodeFlowVideoSettings("seedance-2.0", { mode: "text" });
  assert.equal(resolveNodeFlowVideoGeneration(node(text), []).input.audio, true);
  const muted = resolveNodeFlowVideoGeneration(node({ ...text, audio: false }), []).input;
  assert.equal(muted.audio, false);
  assert.equal(
    generateVideoSchema.safeParse({ projectId, prompt: "Move", ...muted }).success,
    true,
  );
  const veo = clampNodeFlowVideoSettings("veo-3.1-fast-generate-preview", {});
  assert.equal("audio" in resolveNodeFlowVideoGeneration(node(veo), inputs(1)).input, false);
});

test("mode capabilities use actual backend support, including the text-only model", () => {
  assert.deepEqual(getNodeFlowVideoModes("seedance-2.5"), ["text"]);
  assert.deepEqual(getNodeFlowVideoModes("seedance-2-5-flash"), ["text"]);
  assert.deepEqual(getNodeFlowVideoModes("veo-3.1-generate-preview"), ["text", "first-frame"]);
  assert.deepEqual(getNodeFlowVideoModes("seedance-2.0"), [
    "text",
    "first-frame",
    "start-end",
    "reference",
  ]);
  assert.deepEqual(getNodeFlowVideoModes("happy-horse"), ["text", "first-frame", "reference"]);
});

test("start-end accepts one or two frames and rejects more with a dedicated key", () => {
  const seedance = clampNodeFlowVideoSettings("seedance-2.0", { mode: "start-end" });
  assert.throws(() => validateNodeFlowVideoInputCount(seedance, 0), /missingVideoInput/);
  for (const count of [1, 2]) {
    assert.doesNotThrow(() => validateNodeFlowVideoInputCount(seedance, count));
    resolveNodeFlowVideoGeneration(node(seedance), inputs(count));
  }
  for (const count of [3, 4])
    assert.throws(
      () => resolveNodeFlowVideoGeneration(node(seedance), inputs(count)),
      /videoTooManyFrames/,
    );
  const firstFrame = clampNodeFlowVideoSettings("seedance-2.0", {});
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node(firstFrame), inputs(0)),
    /missingVideoInput/,
  );
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node(firstFrame), inputs(2)),
    /videoTooManyFrames/,
  );
});

test("input cardinality errors never discard references", () => {
  const original = inputs(3);
  const snapshot = structuredClone(original);
  const seedance = clampNodeFlowVideoSettings("seedance-2.0", {});
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node({ ...seedance, mode: "text" }), original),
    /videoTextHasInputs/,
  );
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node(seedance), inputs(0)),
    /missingVideoInput/,
  );
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node(seedance), inputs(2)),
    /videoTooManyFrames/,
  );
  for (const count of [1, 2]) {
    const settings = { ...seedance, mode: "start-end" as const };
    assert.doesNotThrow(() => resolveNodeFlowVideoGeneration(node(settings), inputs(count)));
  }
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node({ ...seedance, mode: "start-end" }), original),
    /videoTooManyFrames/,
  );
  for (const count of [0, 10])
    assert.throws(
      () => resolveNodeFlowVideoGeneration(node({ ...seedance, mode: "reference" }), inputs(count)),
      /videoReferenceLimit/,
    );
  assert.deepEqual(original, snapshot);
});

test("frame order and multiple-reference order are preserved without mixed fields", () => {
  const settings = clampNodeFlowVideoSettings("minimax-h3", { mode: "start-end" });
  const ordered = inputs(2).reverse();
  const frames = resolveNodeFlowVideoGeneration(node(settings), ordered).input;
  assert.equal(frames.startImage, ordered[0].media.url);
  assert.equal(frames.endImage, ordered[1].media.url);
  assert.equal(frames.referenceImages, undefined);
  const references = resolveNodeFlowVideoGeneration(
    node({ ...settings, mode: "reference" }),
    ordered,
  ).input;
  assert.deepEqual(
    references.referenceImages,
    ordered.map((item) => item.media.url),
  );
  assert.equal(references.startImage, undefined);
  assert.equal(references.endImage, undefined);
});

test("mode switches keep the ordered reference positions", () => {
  const ordered = inputs(3);
  const snapshot = structuredClone(ordered);
  const settings = clampNodeFlowVideoSettings("minimax-h3", {});
  const startEnd = resolveNodeFlowVideoGeneration(
    node({ ...settings, mode: "start-end" }),
    ordered.slice(0, 2),
  ).input;
  assert.deepEqual(
    [startEnd.startImage, startEnd.endImage],
    ordered.slice(0, 2).map((item) => item.media.url),
  );
  const firstFrame = resolveNodeFlowVideoGeneration(
    node({ ...settings, mode: "first-frame" }),
    ordered.slice(0, 1),
  ).input;
  assert.equal(firstFrame.startImage, ordered[0].media.url);
  assert.equal(firstFrame.endImage, undefined);
  const references = resolveNodeFlowVideoGeneration(
    node({ ...settings, mode: "reference" }),
    ordered,
  ).input;
  assert.deepEqual(
    references.referenceImages,
    ordered.map((item) => item.media.url),
  );
  assert.equal("startImage" in references, false);
  assert.equal("endImage" in references, false);
  assert.deepEqual(ordered, snapshot);
});

test("unsupported discrete durations, ratios, resolutions, and modes fail before submission", () => {
  const settings = { ...DEFAULT_NODE_FLOW_VIDEO_SETTINGS };
  for (const patch of [
    { duration: 5 },
    { aspectRatio: "1:1" as const },
    { resolution: "720p" as const },
    { mode: "reference" as const },
    { mode: "start-end" as const },
  ])
    assert.throws(
      () => resolveNodeFlowVideoGeneration(node({ ...settings, ...patch }), inputs(1)),
      /invalidVideoParameters/,
    );
  const textOnly = clampNodeFlowVideoSettings("seedance-2.5", {});
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node({ ...textOnly, mode: "first-frame" }), inputs(1)),
    /invalidVideoParameters/,
  );
  const invalidMedia = inputs(1);
  invalidMedia[0].media.url = "data:image/png;base64,AAAA";
  assert.throws(() => resolveNodeFlowVideoGeneration(node(), invalidMedia), /missingReference/);
});

test("HTTPS media and multimodal/asset inputs validate through the shared compiler", () => {
  const grok = clampNodeFlowVideoSettings("grok-imagine-video-1.5", {});
  const insecure = inputs(1);
  insecure[0].media.url = "http://example.com/image.png";
  assert.throws(() => resolveNodeFlowVideoGeneration(node(grok), insecure), /missingReference/);

  const assetUrl = inputs(1)[0].media.url;
  const withAsset = resolveNodeFlowVideoGeneration(node(), [], { assetReferenceUrls: [assetUrl] });
  assert.equal(withAsset.input.startImage, assetUrl);

  const happywan = clampNodeFlowVideoSettings("happywan", { mode: "reference" });
  const multi = resolveNodeFlowVideoGeneration(node(happywan), [
    ...inputs(1),
    {
      nodeId: "vid-ref",
      mediaType: "video",
      media: { id: "vid-1", url: "https://img.berryon.ai/clip.mp4", duration: 6 },
    },
    {
      nodeId: "aud-ref",
      mediaType: "audio",
      media: { id: "aud-1", url: "https://img.berryon.ai/bgm.mp3", duration: 4 },
    },
  ]);
  assert.deepEqual(multi.input.referenceVideos, ["https://img.berryon.ai/clip.mp4"]);
  assert.deepEqual(multi.input.referenceAudios, ["https://img.berryon.ai/bgm.mp3"]);

  assert.throws(
    () =>
      resolveNodeFlowVideoGeneration(node(), [
        ...inputs(1),
        {
          nodeId: "vid-ref",
          mediaType: "video",
          media: { id: "vid-1", url: "https://img.berryon.ai/clip.mp4" },
        },
      ]),
    /videoUnsupportedMediaRef/,
  );
});

test("model switches retain legal values and remove incompatible resolution without touching input state", () => {
  const seedance = clampNodeFlowVideoSettings("seedance-2.0", {
    duration: 8,
    aspectRatio: "9:16",
    mode: "reference",
    resolution: "1080p",
  });
  const veo = clampNodeFlowVideoSettings("veo-3.1-fast-generate-preview", seedance);
  assert.deepEqual(veo, {
    model: "veo-3.1-fast-generate-preview",
    mode: "first-frame",
    duration: 8,
    aspectRatio: "9:16",
  });
  assert.equal(clampNodeFlowVideoSettings("seedance-2.5", seedance).mode, "text");
  const restored = nodeFlowNodeSchema.parse(JSON.parse(JSON.stringify(node(seedance))));
  assert.deepEqual(restored.draft.video, seedance);
});

test("resolution is explicit for selectable models and drives the existing credit quote", () => {
  const settings = clampNodeFlowVideoSettings("happy-horse", { mode: "text", duration: 5 });
  const low = resolveNodeFlowVideoGeneration(node({ ...settings, resolution: "720p" }), []).input;
  const high = resolveNodeFlowVideoGeneration(node({ ...settings, resolution: "1080p" }), []).input;
  const quote = (input: typeof low) =>
    quoteVideoMicroUsd({
      modelId: input.model,
      duration: input.duration,
      resolution: input.resolution,
    }).microUsd;
  assert.ok(quote(high) > quote(low));
  assert.equal(
    resolveNodeFlowVideoGeneration(node({ ...settings, resolution: undefined }), []).input
      .resolution,
    "720p",
  );
});
