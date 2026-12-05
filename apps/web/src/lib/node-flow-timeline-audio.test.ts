import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimeline,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  buildNodeFlowTimeline,
  moveNodeFlowTimelineShot,
  NODE_FLOW_MUSIC_DEFAULTS,
  NODE_FLOW_MUSIC_TRACK_URLS,
  type NodeFlowTimelineAudioPlan,
  setNodeFlowTimelineAudio,
  setNodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
  withNodeFlowTimeline,
  withoutNodeFlowTimelineShots,
} from "./node-flow-timeline.ts";

/** P0 #2b soundtrack contract: plan defaults, persisted read/write and the audio setter. */

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: { title?: string; video?: NodeFlowVideoDraft } = {},
): NodeFlowNode {
  return createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: `Prompt ${id}`,
    video: options.video ?? BASE_VIDEO,
  });
}

function documentWith(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

function timelineDocument(nodes: NodeFlowNode[], timeline: NodeFlowTimeline): NodeFlowDocument {
  const document = documentWith(nodes);
  document.timeline = timeline;
  return document;
}

function assertValidDocument(document: NodeFlowDocument): void {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(
    parsed.success,
    parsed.success ? undefined : JSON.stringify(parsed.error.issues, null, 2),
  );
}

test("plan audio defaults to the shared defaults and maps bundled music tracks", () => {
  assert.deepEqual(buildNodeFlowTimeline(createNodeFlowDocument()).audio, NODE_FLOW_MUSIC_DEFAULTS);
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  assert.deepEqual(buildNodeFlowTimeline(document).audio, NODE_FLOW_MUSIC_DEFAULTS);
  assert.deepEqual(NODE_FLOW_MUSIC_TRACK_URLS, {
    "rain-ambient": "/audio/rain-ambient.mp3",
    "soft-pulse": "/audio/soft-pulse.mp3",
    "night-air": "/audio/night-air.mp3",
  });
});

test("build reads persisted audio and clamps or ignores invalid values", () => {
  const persisted = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a" }],
    transition: "cut",
    audio: { musicTrack: "night-air", musicVolume: 0.6, shotAudioVolume: 0.7, duckMusic: false },
  });
  assert.deepEqual(buildNodeFlowTimeline(persisted).audio, {
    musicTrack: "night-air",
    musicVolume: 0.6,
    shotAudioVolume: 0.7,
    duckMusic: false,
    musicUrl: null,
    musicName: null,
  });

  const partial = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a" }],
    transition: "cut",
    audio: { musicVolume: 0.5 },
  });
  assert.deepEqual(buildNodeFlowTimeline(partial).audio, {
    ...NODE_FLOW_MUSIC_DEFAULTS,
    musicVolume: 0.5,
  });

  // In-memory junk is clamped (volumes) or replaced by the default (track, duck).
  const junk = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a" }],
    transition: "cut",
    audio: {
      musicTrack: "jazz" as never,
      musicVolume: 1.5,
      shotAudioVolume: -0.5,
      duckMusic: "yes" as never,
    },
  });
  assert.deepEqual(buildNodeFlowTimeline(junk).audio, {
    musicTrack: "none",
    musicVolume: 1,
    shotAudioVolume: 0,
    duckMusic: true,
    musicUrl: null,
    musicName: null,
  });
});

test("write-back omits default audio and persists the full object for any non-default", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const defaultPlan = buildNodeFlowTimeline(document);

  const plain = withNodeFlowTimeline(document, defaultPlan);
  assertValidDocument(plain);
  assert.equal("audio" in (plain.timeline ?? {}), false);

  // A single non-default field persists all four fields as one complete object.
  const duckOnly = withNodeFlowTimeline(document, {
    ...defaultPlan,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS, duckMusic: false },
  });
  assertValidDocument(duckOnly);
  assert.deepEqual(duckOnly.timeline?.audio, {
    musicTrack: "none",
    musicVolume: 0.35,
    shotAudioVolume: 1,
    duckMusic: false,
  });

  const customPlan: NodeFlowTimelineAudioPlan = {
    musicTrack: "soft-pulse",
    musicVolume: 0.5,
    shotAudioVolume: 0.8,
    duckMusic: false,
    musicUrl: null,
    musicName: null,
  };
  const custom = withNodeFlowTimeline(document, { ...defaultPlan, audio: customPlan });
  assertValidDocument(custom);
  assert.deepEqual(custom.timeline?.audio, {
    musicTrack: "soft-pulse",
    musicVolume: 0.5,
    shotAudioVolume: 0.8,
    duckMusic: false,
  });
  assert.deepEqual(Object.keys(custom.timeline?.audio ?? {}).sort(), [
    "duckMusic",
    "musicTrack",
    "musicVolume",
    "shotAudioVolume",
  ]);

  // Re-writing the same plan returns the same document reference.
  assert.equal(withNodeFlowTimeline(custom, { ...defaultPlan, audio: customPlan }), custom);
});

test("setNodeFlowTimelineAudio merges, clamps and persists soundtrack settings", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const withMusic = setNodeFlowTimelineAudio(document, { musicTrack: "rain-ambient" });
  assertValidDocument(withMusic);
  assert.deepEqual(buildNodeFlowTimeline(withMusic).audio, {
    ...NODE_FLOW_MUSIC_DEFAULTS,
    musicTrack: "rain-ambient",
  });
  assert.deepEqual(withMusic.timeline?.audio, {
    musicTrack: "rain-ambient",
    musicVolume: 0.35,
    shotAudioVolume: 1,
    duckMusic: true,
  });
  assert.equal(document.timeline, undefined, "the input document is not mutated");

  const mixed = setNodeFlowTimelineAudio(withMusic, {
    musicVolume: 0.6,
    shotAudioVolume: 0.25,
    duckMusic: false,
  });
  assertValidDocument(mixed);
  assert.deepEqual(buildNodeFlowTimeline(mixed).audio, {
    musicTrack: "rain-ambient",
    musicVolume: 0.6,
    shotAudioVolume: 0.25,
    duckMusic: false,
    musicUrl: null,
    musicName: null,
  });

  const clamped = setNodeFlowTimelineAudio(mixed, { musicVolume: 1.7, shotAudioVolume: -0.4 });
  assertValidDocument(clamped);
  assert.deepEqual(buildNodeFlowTimeline(clamped).audio, {
    musicTrack: "rain-ambient",
    musicVolume: 1,
    shotAudioVolume: 0,
    duckMusic: false,
    musicUrl: null,
    musicName: null,
  });

  // Unknown track, non-boolean duck, non-finite volume and empty patches are no-ops.
  assert.equal(setNodeFlowTimelineAudio(clamped, {}), clamped);
  assert.equal(setNodeFlowTimelineAudio(clamped, { musicTrack: "jazz" as never }), clamped);
  assert.equal(setNodeFlowTimelineAudio(clamped, { duckMusic: "yes" as never }), clamped);
  assert.equal(setNodeFlowTimelineAudio(clamped, { musicVolume: Number.NaN }), clamped);
});

test("resetting audio to defaults removes the field while other timeline state stays", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const custom = setNodeFlowTimelineAudio(document, {
    musicTrack: "night-air",
    musicVolume: 0.5,
    duckMusic: false,
  });
  const trackOnly = setNodeFlowTimelineAudio(custom, {
    musicTrack: "none",
    duckMusic: true,
    musicVolume: NODE_FLOW_MUSIC_DEFAULTS.musicVolume,
    shotAudioVolume: NODE_FLOW_MUSIC_DEFAULTS.shotAudioVolume,
  });
  assertValidDocument(trackOnly);
  assert.deepEqual(trackOnly.timeline?.shots, [{ nodeId: "a", trimStart: 0, trimEnd: 4 }]);
  assert.equal("audio" in (trackOnly.timeline ?? {}), false);
  assert.deepEqual(buildNodeFlowTimeline(trackOnly).audio, NODE_FLOW_MUSIC_DEFAULTS);
});

test("audio survives move, transition, update and shot pruning", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    {
      shots: [{ nodeId: "a", trimStart: 1 }, { nodeId: "b" }],
      transition: "fade",
      audio: { musicTrack: "soft-pulse", musicVolume: 0.4 },
    },
  );
  assert.equal(buildNodeFlowTimeline(document).audio.musicTrack, "soft-pulse");

  for (const next of [
    moveNodeFlowTimelineShot(document, "a", 1),
    setNodeFlowTimelineTransition(document, "cut"),
    updateNodeFlowTimelineShot(document, "a", { trimStart: 0.5 }),
    withoutNodeFlowTimelineShots(document, ["a"]),
  ]) {
    assertValidDocument(next);
    assert.equal(next.timeline?.audio?.musicTrack, "soft-pulse");
    assert.equal(next.timeline?.audio?.musicVolume, 0.4);
  }
});

test("audio setters are safe on a document without video nodes", () => {
  const empty = createNodeFlowDocument();
  assert.equal(setNodeFlowTimelineAudio(empty, { musicTrack: "rain-ambient" }), empty);
  assert.equal(setNodeFlowTimelineAudio(empty, {}), empty);
  const imageOnly = documentWith([createNodeFlowNode("image", { x: 0, y: 0 }, { id: "still" })]);
  assert.equal(setNodeFlowTimelineAudio(imageOnly, { musicTrack: "rain-ambient" }), imageOnly);
});
