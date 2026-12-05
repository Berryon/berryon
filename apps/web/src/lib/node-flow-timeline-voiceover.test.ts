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
  getNodeFlowTimelineVoiceoverUrls,
  NODE_FLOW_MUSIC_DEFAULTS,
  type NodeFlowTimelinePlan,
  setNodeFlowTimelineAudio,
  updateNodeFlowTimelineShot,
  withNodeFlowTimeline,
} from "./node-flow-timeline.ts";

/** P0 #2c uploaded audio contract: per-shot voiceover, custom music and their timeline windows. */

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

const VOICE_URL = "https://cdn.example.com/voice/take-1.mp3";
const MUSIC_URL = "https://cdn.example.com/music/theme.mp3";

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

function shotOf(plan: NodeFlowTimelinePlan, nodeId: string) {
  const shot = plan.shots.find((entry) => entry.nodeId === nodeId);
  assert.ok(shot);
  return shot;
}

function assertClose(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not close to ${expected}`);
}

test("voiceover and custom music fields default to null and read persisted trimmed values", () => {
  const bare = buildNodeFlowTimeline(documentWith([videoNode("a", { x: 0, y: 0 })]));
  assert.equal(shotOf(bare, "a").voiceoverUrl, null);
  assert.equal(shotOf(bare, "a").voiceoverName, null);
  assert.equal(bare.audio.musicUrl, null);
  assert.equal(bare.audio.musicName, null);

  const persisted = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [
      {
        nodeId: "a",
        voiceoverUrl: `  ${VOICE_URL}  `,
        voiceoverName: "  Take one  ",
      },
    ],
    transition: "cut",
    audio: { musicTrack: "soft-pulse", musicUrl: `  ${MUSIC_URL}  `, musicName: "  Theme  " },
  });
  const plan = buildNodeFlowTimeline(persisted);
  assert.equal(shotOf(plan, "a").voiceoverUrl, VOICE_URL);
  assert.equal(shotOf(plan, "a").voiceoverName, "Take one");
  assert.equal(plan.audio.musicUrl, MUSIC_URL);
  assert.equal(plan.audio.musicName, "Theme");

  // Whitespace-only persisted values degrade to null; over-long persisted names are capped.
  const messy = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [
      {
        nodeId: "a",
        voiceoverUrl: "   ",
        voiceoverName: "n".repeat(150),
      },
    ],
    transition: "cut",
    audio: { musicUrl: "   ", musicName: "m".repeat(150) },
  });
  const messyPlan = buildNodeFlowTimeline(messy);
  assert.equal(shotOf(messyPlan, "a").voiceoverUrl, null);
  assert.equal(shotOf(messyPlan, "a").voiceoverName?.length, 120);
  assert.equal(messyPlan.audio.musicUrl, null);
  assert.equal(messyPlan.audio.musicName?.length, 120);
});

test("write-back persists only non-empty voiceover and custom music fields", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.map((shot, index) =>
    index === 0
      ? {
          ...shot,
          voiceoverUrl: ` ${VOICE_URL} `,
          voiceoverName: "  Take one  ",
        }
      : { ...shot, voiceoverUrl: "   ", voiceoverName: "" },
  );

  const plain = withNodeFlowTimeline(document, { ...plan, shots });
  assertValidDocument(plain);
  assert.deepEqual(plain.timeline?.shots[0]?.voiceoverUrl, VOICE_URL);
  assert.deepEqual(plain.timeline?.shots[0]?.voiceoverName, "Take one");
  assert.equal("voiceoverUrl" in (plain.timeline?.shots[1] ?? {}), false);
  assert.equal("voiceoverName" in (plain.timeline?.shots[1] ?? {}), false);

  const customAudio = withNodeFlowTimeline(document, {
    ...plan,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS, musicUrl: MUSIC_URL, musicName: "Theme" },
  });
  assertValidDocument(customAudio);
  assert.deepEqual(customAudio.timeline?.audio, {
    musicTrack: "none",
    musicVolume: 0.35,
    shotAudioVolume: 1,
    duckMusic: true,
    musicUrl: MUSIC_URL,
    musicName: "Theme",
  });

  // A music URL alone is enough to persist the audio slice, and the name is omitted when empty.
  const urlOnly = withNodeFlowTimeline(document, {
    ...plan,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS, musicUrl: ` ${MUSIC_URL} `, musicName: "   " },
  });
  assertValidDocument(urlOnly);
  assert.equal(urlOnly.timeline?.audio?.musicUrl, MUSIC_URL);
  assert.equal("musicName" in (urlOnly.timeline?.audio ?? {}), false);

  // Unchanged plans keep the document reference.
  assert.equal(withNodeFlowTimeline(plain, { ...plan, shots }), plain);
});

test("update sets, trims, validates and clears shot voiceover", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const withVoice = updateNodeFlowTimelineShot(document, "a", {
    voiceoverUrl: `  ${VOICE_URL}  `,
    voiceoverName: `  ${"n".repeat(150)}  `,
  });
  assertValidDocument(withVoice);
  assert.equal(withVoice.timeline?.shots[0]?.voiceoverUrl, VOICE_URL);
  assert.equal(withVoice.timeline?.shots[0]?.voiceoverName?.length, 120);
  assert.equal(document.timeline, undefined, "the input document is not mutated");
  assert.equal(shotOf(buildNodeFlowTimeline(withVoice), "a").voiceoverUrl, VOICE_URL);

  // Invalid URLs (bad protocol, not a URL, over-long) are ignored and keep the current value.
  for (const voiceoverUrl of [
    "ftp://cdn.example.com/voice.mp3",
    "not a url",
    `https://cdn.example.com/${"x".repeat(2100)}`,
  ]) {
    assert.equal(updateNodeFlowTimelineShot(withVoice, "a", { voiceoverUrl }), withVoice);
  }

  // null, "" and whitespace clear the field; a missing node is a no-op.
  for (const clear of [null, "", "   "] as const) {
    const cleared = updateNodeFlowTimelineShot(withVoice, "a", { voiceoverUrl: clear });
    assertValidDocument(cleared);
    assert.equal("voiceoverUrl" in (cleared.timeline?.shots[0] ?? {}), false);
    assert.equal(shotOf(buildNodeFlowTimeline(cleared), "a").voiceoverUrl, null);
    const nameCleared = updateNodeFlowTimelineShot(withVoice, "a", { voiceoverName: clear });
    assert.equal("voiceoverName" in (nameCleared.timeline?.shots[0] ?? {}), false);
  }
  assert.equal(
    updateNodeFlowTimelineShot(withVoice, "missing", { voiceoverUrl: VOICE_URL }),
    withVoice,
  );

  // Voiceover updates do not disturb the trim window or narration.
  const narrated = updateNodeFlowTimelineShot(withVoice, "a", {
    trimStart: 1,
    trimEnd: 3,
    narration: "Line",
  });
  const shot = shotOf(buildNodeFlowTimeline(narrated), "a");
  assert.deepEqual([shot.trimStart, shot.trimEnd, shot.narration], [1, 3, "Line"]);
  assert.equal(shot.voiceoverUrl, VOICE_URL);
});

test("setNodeFlowTimelineAudio sets and clears custom music without touching the built-in track", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 })]);
  const custom = setNodeFlowTimelineAudio(document, {
    musicTrack: "rain-ambient",
    musicUrl: ` ${MUSIC_URL} `,
    musicName: `  ${"m".repeat(150)}  `,
  });
  assertValidDocument(custom);
  const customPlan = buildNodeFlowTimeline(custom);
  assert.equal(customPlan.audio.musicTrack, "rain-ambient");
  assert.equal(customPlan.audio.musicUrl, MUSIC_URL);
  assert.equal(customPlan.audio.musicName?.length, 120);
  assert.equal(custom.timeline?.audio?.musicName?.length, 120);

  // Clearing the custom URL keeps the built-in track and the display name.
  const urlCleared = setNodeFlowTimelineAudio(custom, { musicUrl: null });
  assertValidDocument(urlCleared);
  assert.equal(urlCleared.timeline?.audio?.musicUrl, undefined);
  assert.equal(buildNodeFlowTimeline(urlCleared).audio.musicUrl, null);
  assert.equal(buildNodeFlowTimeline(urlCleared).audio.musicTrack, "rain-ambient");
  assert.equal(buildNodeFlowTimeline(urlCleared).audio.musicName?.length, 120);

  // Invalid URLs are ignored (same reference); null/"" clears the name.
  assert.equal(
    setNodeFlowTimelineAudio(custom, { musicUrl: "ftp://cdn.example.com/theme.mp3" }),
    custom,
  );
  assert.equal(setNodeFlowTimelineAudio(custom, { musicUrl: "not a url" }), custom);
  const nameCleared = setNodeFlowTimelineAudio(custom, { musicName: "" });
  assertValidDocument(nameCleared);
  assert.equal(buildNodeFlowTimeline(nameCleared).audio.musicName, null);
  assert.equal(buildNodeFlowTimeline(nameCleared).audio.musicUrl, MUSIC_URL);

  const empty = createNodeFlowDocument();
  assert.equal(setNodeFlowTimelineAudio(empty, { musicUrl: MUSIC_URL }), empty);
});

test("voiceover windows follow trimmed shot durations and skip shots without audio", () => {
  const document = timelineDocument(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 0, y: 100 }),
      videoNode("c", { x: 0, y: 200 }),
      videoNode("d", { x: 0, y: 300 }),
    ],
    {
      shots: [
        { nodeId: "a", trimStart: 0, trimEnd: 2.5 },
        { nodeId: "b", trimStart: 0.5, trimEnd: 1.5 },
        { nodeId: "c", trimStart: 0, trimEnd: 3 },
        { nodeId: "d", trimStart: 1, trimEnd: 2 },
      ],
      transition: "cut",
    },
  );
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.map((shot) =>
    shot.nodeId === "a"
      ? { ...shot, voiceoverUrl: ` ${VOICE_URL} ` }
      : shot.nodeId === "c"
        ? { ...shot, voiceoverUrl: "https://cdn.example.com/voice/take-2.mp3" }
        : shot,
  );

  const windows = getNodeFlowTimelineVoiceoverUrls({ ...plan, shots });
  assert.equal(windows.length, 2);
  assert.deepEqual(
    windows.map((window) => [window.shotIndex, window.url]),
    [
      [0, VOICE_URL],
      [2, "https://cdn.example.com/voice/take-2.mp3"],
    ],
  );
  // The window spans the whole trimmed shot: b lasts 1s, so c starts at 2.5 + 1 = 3.5s.
  assertClose(windows[0]?.startSeconds ?? -1, 0);
  assertClose(windows[0]?.endSeconds ?? -1, 2.5);
  assertClose(windows[1]?.startSeconds ?? -1, 3.5);
  assertClose(windows[1]?.endSeconds ?? -1, 6.5);

  // No voiceover anywhere means no windows, even with music configured.
  assert.deepEqual(
    getNodeFlowTimelineVoiceoverUrls({
      ...plan,
      audio: { ...plan.audio, musicTrack: "rain-ambient" },
    }),
    [],
  );
});

test("voiceover and custom music outputs all validate against the shared schema", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);
  const plan = buildNodeFlowTimeline(document);
  const outputs = [
    updateNodeFlowTimelineShot(document, "a", {
      voiceoverUrl: VOICE_URL,
      voiceoverName: "Take one",
    }),
    setNodeFlowTimelineAudio(document, {
      musicTrack: "night-air",
      musicUrl: MUSIC_URL,
      musicName: "Theme",
    }),
    withNodeFlowTimeline(document, {
      ...plan,
      shots: plan.shots.map((shot) => ({
        ...shot,
        voiceoverUrl: VOICE_URL,
        voiceoverName: "Take one",
      })),
      audio: { ...NODE_FLOW_MUSIC_DEFAULTS, musicUrl: MUSIC_URL, musicName: "Theme" },
    }),
  ];
  for (const output of outputs) assertValidDocument(output);
});
