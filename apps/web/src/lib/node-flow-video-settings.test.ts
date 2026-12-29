import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateVideoSchema,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  nodeFlowNodeSchema,
  quoteVideoMicroUsd,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import { applyNodeFlowTask, beginNodeFlowRun, createNodeFlowRun } from "./node-flow.ts";
import {
  clampNodeFlowVideoSettings,
  DEFAULT_NODE_FLOW_VIDEO_SETTINGS,
  getNodeFlowVideoDraftSettings,
  getNodeFlowVideoModes,
  resolveNodeFlowVideoGeneration,
  resolveNodeFlowVideoSettings,
  syncNodeFlowVideoEdges,
  validateNodeFlowVideoClipDurations,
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
  assert.ok(VIDEO_MODEL_LIST.length > 0);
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

test("video/audio references select reference mode, including clip-only requests", () => {
  for (const model of ["happywan", "happywan-prime", "magi-2"] as const) {
    const video = node(clampNodeFlowVideoSettings(model, { mode: "text" }));
    const clip = {
      nodeId: "clip",
      mediaType: "video" as const,
      media: { id: "video", url: "https://img.berryon.ai/a.mp4", duration: 4 },
    };
    const audio = {
      nodeId: "audio",
      mediaType: "audio" as const,
      media: { id: "audio", url: "https://img.berryon.ai/b.mp3", duration: 3 },
    };
    for (const refs of [[clip], [audio], [...inputs(1), clip, audio]]) {
      const { input } = resolveNodeFlowVideoGeneration(video, refs);
      assert.equal(input.videoInputMode, "reference");
      assert.equal(input.startImage, undefined);
      assert.equal(
        generateVideoSchema.safeParse({ ...input, projectId, prompt: "Move" }).success,
        true,
      );
    }
    const { input } = resolveNodeFlowVideoGeneration(video, [clip, audio]);
    assert.deepEqual(input.referenceVideoSeconds, [4]);
    assert.deepEqual(input.referenceAudioSeconds, [3]);
    assert.throws(
      () =>
        resolveNodeFlowVideoGeneration(video, [
          { ...clip, media: { ...clip.media, duration: undefined } },
        ]),
      /videoInvalidClipDuration/,
    );
    assert.throws(
      () => validateNodeFlowVideoInputCount(video.draft.video!, 0, { audioCount: 1 }),
      /videoUnsupportedMediaRef/,
    );
  }
});

test("two prompt assets become the start and end frames on a frame model", () => {
  const video = node(clampNodeFlowVideoSettings("seedance-2.0", { mode: "text" }));
  const urls = inputs(2).map((ref) => ref.media.url);
  const { input } = resolveNodeFlowVideoGeneration(video, [], { assetReferenceUrls: urls });
  assert.equal(input.videoInputMode, "start-end");
  assert.deepEqual([input.startImage, input.endImage], urls);
  assert.equal(video.draft.video?.mode, "text");
});

test("edge insertions and removals synchronize the stored video mode in a single edit", () => {
  const doc = createNodeFlowDocument();
  const target = node(clampNodeFlowVideoSettings("happywan", { mode: "text" }));
  doc.nodes = [
    target,
    ...inputs(2).map(({ nodeId, media }) => ({
      ...node(),
      type: "image" as const,
      id: nodeId,
      media,
    })),
  ];
  const edges = inputs(2).map(({ nodeId }) => ({ id: nodeId, source: nodeId, target: target.id }));
  const first = syncNodeFlowVideoEdges(doc, { ...doc, edges: edges.slice(0, 1) });
  assert.equal(first.nodes[0].draft.video?.mode, "first-frame");
  const both = syncNodeFlowVideoEdges(first, { ...first, edges });
  assert.equal(both.nodes[0].draft.video?.mode, "start-end");
  const none = syncNodeFlowVideoEdges(both, { ...both, edges: [] });
  assert.equal(none.nodes[0].draft.video?.mode, "text");
});

test("completed videos feed downstream reference requests with a duration", () => {
  const doc = createNodeFlowDocument();
  const source = node(clampNodeFlowVideoSettings("seedance-2.0", { mode: "text", duration: 6 }));
  const target = {
    ...node(clampNodeFlowVideoSettings("happywan", { mode: "text" })),
    id: "downstream",
  };
  doc.nodes = [source, target];
  doc.edges = [{ id: "video-video", source: source.id, target: target.id }];
  const run = createNodeFlowRun(doc, source.id, projectId);
  const completed = applyNodeFlowTask(beginNodeFlowRun(doc, run), run.id, {
    id: crypto.randomUUID(),
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      { mediaId: crypto.randomUUID(), url: "https://img.berryon.ai/clip.mp4", mediaType: "video" },
    ],
  });
  const downstream = createNodeFlowRun(completed, target.id, projectId);
  assert.equal(downstream.request.kind, "video");
  if (downstream.request.kind !== "video") throw new Error("expected video");
  assert.equal(downstream.request.input.videoInputMode, "reference");
  assert.deepEqual(downstream.request.input.referenceVideoSeconds, [6]);
});

test("syncNodeFlowVideoEdges steps modes up 0->1->2->3 and down 3->2->1->0", () => {
  const doc = createNodeFlowDocument();
  const target = node(clampNodeFlowVideoSettings("happywan", { mode: "text" }));
  const imageNodes = inputs(3).map(({ nodeId, media }) => ({
    ...node(),
    type: "image" as const,
    id: nodeId,
    media,
  }));
  doc.nodes = [target, ...imageNodes];
  const edges = inputs(3).map(({ nodeId }) => ({
    id: `e-${nodeId}`,
    source: nodeId,
    target: target.id,
  }));

  const step1 = syncNodeFlowVideoEdges(doc, { ...doc, edges: edges.slice(0, 1) });
  assert.equal(step1.nodes[0].draft.video?.mode, "first-frame");

  const step2 = syncNodeFlowVideoEdges(step1, { ...step1, edges: edges.slice(0, 2) });
  assert.equal(step2.nodes[0].draft.video?.mode, "start-end");

  const step3 = syncNodeFlowVideoEdges(step2, { ...step2, edges });
  assert.equal(step3.nodes[0].draft.video?.mode, "reference");

  const down2 = syncNodeFlowVideoEdges(step3, { ...step3, edges: edges.slice(0, 2) });
  assert.equal(down2.nodes[0].draft.video?.mode, "start-end");

  const down1 = syncNodeFlowVideoEdges(down2, { ...down2, edges: edges.slice(0, 1) });
  assert.equal(down1.nodes[0].draft.video?.mode, "first-frame");

  const down0 = syncNodeFlowVideoEdges(down1, { ...down1, edges: [] });
  assert.equal(down0.nodes[0].draft.video?.mode, "text");
});

test("connecting video or audio to a non-multimodal video node auto-switches to happywan reference and disconnects cleanly", () => {
  for (const clipType of ["video", "audio"] as const) {
    const doc = createNodeFlowDocument();
    const target = node(); // Default Veo (no reference video/audio support)
    const clipSource: NodeFlowNode = {
      ...node(),
      id: "clip-src",
      type: clipType,
      media: {
        id: "clip-1",
        url:
          clipType === "video"
            ? "https://img.berryon.ai/clip.mp4"
            : "https://img.berryon.ai/clip.mp3",
        duration: 5,
      },
    };
    const imgSource: NodeFlowNode = {
      ...node(),
      id: "img-src",
      type: "image",
      media: { id: "img-1", url: "https://img.berryon.ai/frame.png" },
    };
    doc.nodes = [target, clipSource, imgSource];

    const connected = syncNodeFlowVideoEdges(doc, {
      ...doc,
      edges: [{ id: "e-clip", source: clipSource.id, target: target.id }],
    });
    assert.equal(connected.nodes[0].draft.video?.model, "happywan");
    assert.equal(connected.nodes[0].draft.video?.mode, "reference");
    assert.equal(connected.nodes[0].draft.video?.resolution, "720p");
    assert.equal(connected.nodes[0].draft.video?.audio, true);

    // Adding an image while clip is attached stays in reference mode
    const withImage = syncNodeFlowVideoEdges(connected, {
      ...connected,
      edges: [...connected.edges, { id: "e-img", source: imgSource.id, target: target.id }],
    });
    assert.equal(withImage.nodes[0].draft.video?.mode, "reference");

    // Removing the clip while 1 image remains steps down to first-frame
    const imageOnly = syncNodeFlowVideoEdges(withImage, {
      ...withImage,
      edges: [{ id: "e-img", source: imgSource.id, target: target.id }],
    });
    assert.equal(imageOnly.nodes[0].draft.video?.model, "happywan");
    assert.equal(imageOnly.nodes[0].draft.video?.mode, "first-frame");

    // Removing the remaining image steps down to text
    const disconnected = syncNodeFlowVideoEdges(imageOnly, {
      ...imageOnly,
      edges: [],
    });
    assert.equal(disconnected.nodes[0].draft.video?.mode, "text");
  }
});

test("mode transitions clamp incompatible magi-2 aspect ratios and validateNodeFlowVideoClipDurations enforces bounds", () => {
  const doc = createNodeFlowDocument();
  const magiImageMode = clampNodeFlowVideoSettings("magi-2", {
    mode: "first-frame",
    aspectRatio: "auto",
  });
  assert.equal(magiImageMode.aspectRatio, "auto");

  const target = node(magiImageMode);
  const imgNodes = inputs(3).map(({ nodeId, media }) => ({
    ...node(),
    type: "image" as const,
    id: nodeId,
    media,
  }));
  const edges = inputs(3).map(({ nodeId }) => ({
    id: `e-${nodeId}`,
    source: nodeId,
    target: target.id,
  }));
  const withOne = { ...doc, nodes: [target, ...imgNodes], edges: edges.slice(0, 1) };

  // Stepping down 1 -> 0 switches first-frame -> text and clamps "auto" -> "16:9"
  const toText = syncNodeFlowVideoEdges(withOne, { ...withOne, edges: [] });
  assert.equal(toText.nodes[0].draft.video?.mode, "text");
  assert.equal(toText.nodes[0].draft.video?.aspectRatio, "16:9");

  // Upgrading 1 -> 3 switches first-frame -> reference and clamps "auto" -> "16:9"
  const toRef = syncNodeFlowVideoEdges(withOne, { ...withOne, edges });
  assert.equal(toRef.nodes[0].draft.video?.mode, "reference");
  assert.equal(toRef.nodes[0].draft.video?.aspectRatio, "16:9");

  assert.deepEqual(validateNodeFlowVideoClipDurations("magi-2", [10, 20], [15, 15]), {
    videoSeconds: [10, 20],
    audioSeconds: [15, 15],
  });
  assert.throws(
    () => validateNodeFlowVideoClipDurations("magi-2", [1.5], []),
    /videoInvalidClipDuration/,
  );
  assert.throws(
    () => validateNodeFlowVideoClipDurations("magi-2", [16, 15], []),
    /videoInvalidClipDuration/,
  );
  assert.doesNotThrow(() => validateNodeFlowVideoClipDurations("happywan", [20, 25], [45]));
  assert.throws(
    () => validateNodeFlowVideoClipDurations("happywan", [20, 26], []),
    /videoInvalidClipDuration/,
  );
});

test("Muse distinguishes the first frame from references and accepts audio without duration", () => {
  const model = "muse-video-2";
  assert.deepEqual(getNodeFlowVideoModes(model), ["text", "first-frame", "reference"]);
  const settings = clampNodeFlowVideoSettings(model, {
    mode: "start-end",
    audio: true,
    resolution: "1080p",
  });
  assert.deepEqual(settings, {
    model,
    mode: "first-frame",
    resolution: "720p",
    aspectRatio: "16:9",
    duration: 5,
  });
  const first = resolveNodeFlowVideoGeneration(node(settings), inputs(1)).input;
  assert.equal(first.startImage, inputs(1)[0].media.url);
  assert.equal(first.videoInputMode, "first-frame");
  assert.throws(
    () => resolveNodeFlowVideoGeneration(node(settings), inputs(2)),
    /videoTooManyFrames/,
  );
  const audio = {
    nodeId: "audio",
    mediaType: "audio" as const,
    media: { id: "audio", url: "https://img.berryon.ai/song.mp3" },
  };
  const audioOnly = resolveNodeFlowVideoGeneration(node(settings), [audio]).input;
  assert.equal(audioOnly.videoInputMode, "reference");
  assert.deepEqual(audioOnly.referenceAudios, [audio.media.url]);
  assert.equal("referenceAudioSeconds" in audioOnly, false);
  generateVideoSchema.parse({ ...audioOnly, projectId, prompt: "Dance to @Audio1" });

  const videos = [4, 4.25, 4.75, 5, 12].map((duration, i) => ({
    nodeId: `clip-${i}`,
    mediaType: "video" as const,
    media: { id: `clip-${i}`, url: `https://img.berryon.ai/clip-${i}.mp4`, duration },
  }));
  const mixed = resolveNodeFlowVideoGeneration(node(settings), [
    ...inputs(20),
    ...videos,
    audio,
  ]).input;
  assert.equal(mixed.videoInputMode, "reference");
  assert.equal(mixed.referenceImages?.length, 20);
  assert.deepEqual(mixed.referenceVideoSeconds, [4, 4.25, 4.75, 5, 12]);
  assert.deepEqual(mixed.referenceAudios, [audio.media.url]);
  generateVideoSchema.parse({ ...mixed, projectId, prompt: "Move like @Video1" });
});

test("Muse validates reference counts and video durations separately from optional audio metadata", () => {
  const model = "muse-video-2";
  const settings = clampNodeFlowVideoSettings(model, { mode: "reference" });
  validateNodeFlowVideoInputCount(settings, 20, { videoCount: 5, audioCount: 5 });
  for (const [images, videoCount, audioCount] of [
    [0, 0, 0],
    [21, 0, 0],
    [0, 6, 0],
    [0, 0, 6],
  ]) {
    assert.throws(
      () => validateNodeFlowVideoInputCount(settings, images, { videoCount, audioCount }),
      /museReferenceLimit/,
    );
  }
  assert.deepEqual(validateNodeFlowVideoClipDurations(model, [30], [0.5, 80]), {
    videoSeconds: [30],
    audioSeconds: [0.5, 80],
  });
  for (const durations of [[undefined], [Number.NaN], [3.999], [4, 26.001]]) {
    assert.throws(
      () => validateNodeFlowVideoClipDurations(model, durations, []),
      /museInvalidVideoDuration/,
    );
  }
});

test("Seedance 2.6 exposes 720p/1080p/4k, 4-30s, frames, and up to 30 references", () => {
  assert.deepEqual(getNodeFlowVideoModes("seedance-2.6"), [
    "text",
    "first-frame",
    "start-end",
    "reference",
  ]);
  const settings = clampNodeFlowVideoSettings("seedance-2.6", {
    mode: "reference",
    resolution: "4k",
    duration: 30,
  });
  assert.equal(settings.resolution, "4k");
  assert.equal(settings.duration, 30);
  assert.doesNotThrow(() => validateNodeFlowVideoInputCount(settings, 30));
  assert.throws(() => validateNodeFlowVideoInputCount(settings, 31), /videoReferenceLimit/);
});

test("Seedance 2.6 Flash exposes 480p/720p/1080p, 4-30s, frames, and up to 10 references", () => {
  assert.deepEqual(getNodeFlowVideoModes("seedance-2.6-flash"), [
    "text",
    "first-frame",
    "start-end",
    "reference",
  ]);
  for (const resolution of ["480p", "720p", "1080p"] as const) {
    const settings = clampNodeFlowVideoSettings("seedance-2.6-flash", {
      mode: "reference",
      resolution,
      duration: 30,
    });
    assert.equal(settings.resolution, resolution);
    assert.equal(settings.duration, 30);
    assert.doesNotThrow(() => validateNodeFlowVideoInputCount(settings, 10));
    assert.throws(() => validateNodeFlowVideoInputCount(settings, 11), /videoReferenceLimit/);
  }
  const fromPro = clampNodeFlowVideoSettings("seedance-2.6-flash", { resolution: "4k" });
  assert.equal(fromPro.resolution, "720p");
});

test("PixVerse restricts auto to reference mode and caps inputs at 30", () => {
  const model = "pixverse-v7";
  assert.deepEqual(getNodeFlowVideoModes(model), ["text", "first-frame", "reference"]);
  const settings = clampNodeFlowVideoSettings(model, { mode: "reference", aspectRatio: "auto" });
  assert.deepEqual(settings, {
    model,
    mode: "reference",
    aspectRatio: "auto",
    resolution: "720p",
    duration: 5,
    audio: true,
  });
  assert.doesNotThrow(() => validateNodeFlowVideoInputCount(settings, 30));
  assert.throws(() => validateNodeFlowVideoInputCount(settings, 31), /videoReferenceLimit/);
  for (const mode of ["text", "first-frame"] as const)
    assert.equal(clampNodeFlowVideoSettings(model, { ...settings, mode }).aspectRatio, "16:9");
});
