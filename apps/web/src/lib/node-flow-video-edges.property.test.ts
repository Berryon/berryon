import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  getVideoModelConfig,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  VIDEO_MODEL_LIST,
  type VideoModel,
} from "@repo/shared";
import fc from "fast-check";
import { createNodeFlowNode } from "./node-flow";
import {
  clampNodeFlowVideoSettings,
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoModes,
  resolveNodeFlowVideoGeneration,
  resolveNodeFlowVideoSettings,
  syncNodeFlowVideoEdges,
  validateNodeFlowVideoInputCount,
} from "./node-flow-video-settings";

const MODEL_IDS = VIDEO_MODEL_LIST.map((model) => model.id);
const TARGET = "target";
const POOL = 6;
type SourceKind = "image" | "video" | "audio";
const SOURCE_KINDS: readonly SourceKind[] = ["image", "video", "audio"];

const modelArb = fc.constantFrom(...MODEL_IDS);
const kindArb = fc.constantFrom(...SOURCE_KINDS);
const modeWishArb = fc.constantFrom<NodeFlowVideoDraft["mode"]>(
  "text",
  "first-frame",
  "start-end",
  "reference",
);

const sourceId = (kind: SourceKind, index: number) => `${kind}-${index}`;

/** One video node under test plus a fixed pool of image/video/audio sources and no edges. */
function buildDocument(model: VideoModel, mode: NodeFlowVideoDraft["mode"]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  const target = createNodeFlowNode("video", { x: 0, y: 0 }, { id: TARGET, prompt: "go" });
  target.draft = { ...target.draft, video: clampNodeFlowVideoSettings(model, { mode }) };
  document.nodes.push(target);
  for (const kind of SOURCE_KINDS) {
    for (let index = 0; index < POOL; index += 1) {
      document.nodes.push(
        createNodeFlowNode(kind, { x: 10 * index, y: 10 }, { id: sourceId(kind, index) }),
      );
    }
  }
  return document;
}

interface Toggle {
  kind: SourceKind;
  index: number;
}
const toggleArb: fc.Arbitrary<Toggle> = fc.record({
  kind: kindArb,
  index: fc.integer({ min: 0, max: POOL - 1 }),
});

function hasEdge(document: NodeFlowDocument, id: string): boolean {
  return document.edges.some((edge) => edge.source === id && edge.target === TARGET);
}

/** Adds or removes one edge and runs the editor's edge sync, like a canvas connect/delete. */
function toggle(document: NodeFlowDocument, { kind, index }: Toggle): NodeFlowDocument {
  const id = sourceId(kind, index);
  const edges = hasEdge(document, id)
    ? document.edges.filter((edge) => !(edge.source === id && edge.target === TARGET))
    : [...document.edges, { id: `edge-${id}`, source: id, target: TARGET }];
  return syncNodeFlowVideoEdges(document, { ...document, edges });
}

function counts(document: NodeFlowDocument) {
  const result = { image: 0, video: 0, audio: 0 };
  for (const edge of document.edges) {
    if (edge.target !== TARGET) continue;
    const type = document.nodes.find((node) => node.id === edge.source)?.type;
    if (type === "image" || type === "video" || type === "audio") result[type] += 1;
  }
  return result;
}

function targetNode(document: NodeFlowDocument): NodeFlowNode {
  return document.nodes.find((node) => node.id === TARGET) as NodeFlowNode;
}

function assertSettingsInvariant(document: NodeFlowDocument) {
  const node = targetNode(document);
  const settings = resolveNodeFlowVideoSettings(node);
  assert.ok(
    getNodeFlowVideoAspectRatios(settings.model, settings.mode).includes(settings.aspectRatio),
    `aspect ratio ${settings.aspectRatio} not allowed for ${settings.model}/${settings.mode}`,
  );
  assert.ok(getNodeFlowVideoModes(settings.model).includes(settings.mode));
  return settings;
}

const NUM_RUNS = 300;

test("video settings stay valid and clip-capable under random image/video/audio edge sequences", () => {
  fc.assert(
    fc.property(
      modelArb,
      modeWishArb,
      fc.array(toggleArb, { minLength: 0, maxLength: 30 }),
      (model, mode, toggles) => {
        let document = buildDocument(model, mode);
        for (const step of toggles) {
          const before = counts(document);
          document = toggle(document, step);
          const settings = assertSettingsInvariant(document);
          const after = counts(document);
          const config = getVideoModelConfig(settings.model);
          if (after.video + after.audio > 0) {
            // Clips only ever sit on a model that can take them, in reference mode.
            assert.equal(settings.mode, "reference");
            if (after.video > 0) assert.ok((config.maxReferenceVideos ?? 0) > 0);
            if (after.audio > 0) assert.ok((config.maxReferenceAudios ?? 0) > 0);
          }
          if (after.video > before.video || after.audio > before.audio) {
            if (after.video > 0) assert.ok((config.maxReferenceVideos ?? 0) > 0);
            if (after.audio > 0) assert.ok((config.maxReferenceAudios ?? 0) > 0);
            assert.equal(settings.mode, "reference");
          }
        }
      },
    ),
    { seed: 20_261_214, numRuns: NUM_RUNS },
  );
});

test("a bulk edge replacement keeps the same settings invariants as one-by-one edits", () => {
  fc.assert(
    fc.property(
      modelArb,
      modeWishArb,
      fc.array(fc.array(toggleArb, { maxLength: 12 }), { minLength: 1, maxLength: 5 }),
      (model, mode, batches) => {
        let document = buildDocument(model, mode);
        for (const batch of batches) {
          const chosen = new Map(batch.map((item) => [sourceId(item.kind, item.index), item]));
          const edges = [...chosen.keys()].map((id) => ({
            id: `edge-${id}`,
            source: id,
            target: TARGET,
          }));
          document = syncNodeFlowVideoEdges(document, { ...document, edges });
          const settings = assertSettingsInvariant(document);
          const after = counts(document);
          const config = getVideoModelConfig(settings.model);
          if (after.video > 0) assert.ok((config.maxReferenceVideos ?? 0) > 0);
          if (after.audio > 0) assert.ok((config.maxReferenceAudios ?? 0) > 0);
        }
      },
    ),
    { seed: 20_261_215, numRuns: NUM_RUNS },
  );
});

/** Can this model express exactly `frames` image inputs in one of its modes? */
function expressibleFrames(model: VideoModel, frames: number): boolean {
  const config = getVideoModelConfig(model);
  const modes = getNodeFlowVideoModes(model);
  if (frames === 0) return true;
  if (frames === 1) return modes.includes("first-frame") || modes.includes("reference");
  if (frames === 2) {
    return (
      modes.includes("start-end") ||
      (modes.includes("reference") && (config.maxReferenceImages ?? 1) >= 2)
    );
  }
  return false;
}

test("removing every clip and stepping images down to k recovers a valid k-frame mode", () => {
  fc.assert(
    fc.property(
      modelArb,
      modeWishArb,
      fc.integer({ min: 0, max: POOL }),
      fc.array(fc.constantFrom<"video" | "audio">("video", "audio"), {
        minLength: 1,
        maxLength: POOL,
      }),
      fc.constantFrom(0, 1, 2),
      fc.boolean(),
      (model, mode, imageTotal, clipKinds, k, removeClipsTogether) => {
        let document = buildDocument(model, mode);
        const imageCount = Math.max(imageTotal, k);
        for (let index = 0; index < imageCount; index += 1) {
          document = toggle(document, { kind: "image", index });
        }
        // Distinct clip sources, mixed video/audio.
        const clips = clipKinds.map((kind, index) => ({ kind, index }));
        for (const clip of clips) document = toggle(document, clip);
        assert.equal(assertSettingsInvariant(document).mode, "reference");

        if (removeClipsTogether) {
          const clipIds = new Set(clips.map((clip) => sourceId(clip.kind, clip.index)));
          const edges = document.edges.filter((edge) => !clipIds.has(edge.source));
          document = syncNodeFlowVideoEdges(document, { ...document, edges });
        } else {
          for (const clip of clips) document = toggle(document, clip);
        }
        for (let index = imageCount - 1; index >= k; index -= 1) {
          document = toggle(document, { kind: "image", index });
        }

        const settings = assertSettingsInvariant(document);
        assert.deepEqual(counts(document), { image: k, video: 0, audio: 0 });
        if (k === 0) {
          assert.equal(settings.mode, "text");
        } else if (expressibleFrames(settings.model, k)) {
          // Never throws for the frame count that is actually connected.
          validateNodeFlowVideoInputCount(settings, k);
          if (k === 1) assert.equal(settings.mode, "first-frame");
          if (k === 2) {
            const expected = getNodeFlowVideoModes(settings.model).includes("start-end")
              ? "start-end"
              : "reference";
            assert.equal(settings.mode, expected);
          }
        }
      },
    ),
    { seed: 20_261_216, numRuns: NUM_RUNS },
  );
});

test("without an edge change a manual 1-frame start-end keeps compiling to a first-frame request", () => {
  const startEndModels = MODEL_IDS.filter((id) => getNodeFlowVideoModes(id).includes("start-end"));
  assert.ok(startEndModels.length > 0);
  fc.assert(
    fc.property(
      fc.constantFrom(...startEndModels),
      fc.webUrl({ validSchemes: ["https"] }),
      (model, url) => {
        const node = createNodeFlowNode("video", { x: 0, y: 0 }, { id: TARGET, prompt: "go" });
        node.draft = {
          ...node.draft,
          video: clampNodeFlowVideoSettings(model, { mode: "start-end" }),
        };
        const imageUrl = `https://img.berryon.ai/${encodeURIComponent(url).slice(0, 40)}.png`;
        const { input } = resolveNodeFlowVideoGeneration(node, [
          {
            nodeId: "image-0",
            mediaType: "image",
            media: { id: "m0", url: imageUrl },
          } as never,
        ]);
        assert.equal(input.videoInputMode, "first-frame");
        assert.equal((input as { startImage?: string }).startImage, imageUrl);
        assert.equal((input as { endImage?: string }).endImage, undefined);
        // The persisted manual mode is untouched by a pure resolve.
        assert.equal(node.draft.video?.mode, "start-end");
      },
    ),
    { seed: 20_261_217, numRuns: 100 },
  );
});
