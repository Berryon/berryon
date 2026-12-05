import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  generateVideoSchema,
  type NodeFlowDocument,
  type NodeFlowMedia,
  type NodeFlowNode,
  type NodeFlowRunRecord,
  type NodeFlowTimeline,
  type NodeFlowVideoDraft,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  buildNodeFlowSrt,
  buildNodeFlowTimeline,
  getNodeFlowTimelineSubtitleCues,
  moveNodeFlowTimelineShot,
  NODE_FLOW_MUSIC_DEFAULTS,
  NODE_FLOW_TIMELINE_DEFAULT_DURATION,
  type NodeFlowTimelinePlan,
  type NodeFlowTimelineShotPlan,
  normalizeNodeFlowTimeline,
  setNodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
  withNodeFlowTimeline,
  withoutNodeFlowTimelineShots,
} from "./node-flow-timeline.ts";

const PROJECT_ID = "00000000-0000-4000-8000-000000000001";

const BASE_VIDEO: NodeFlowVideoDraft = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 4,
  aspectRatio: "16:9",
};

interface VideoNodeOptions {
  title?: string;
  prompt?: string;
  video?: NodeFlowVideoDraft;
  media?: NodeFlowMedia;
}

function videoNode(
  id: string,
  position: { x: number; y: number },
  options: VideoNodeOptions = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", position, {
    id,
    title: options.title ?? id,
    prompt: options.prompt ?? `Prompt ${id}`,
    video: options.video ?? BASE_VIDEO,
  });
  if (options.media) node.media = options.media;
  return node;
}

function documentWith(nodes: NodeFlowNode[], runs: NodeFlowRunRecord[] = []): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  document.runs.push(...runs);
  return document;
}

function timelineDocument(
  nodes: NodeFlowNode[],
  timeline: NodeFlowTimeline,
  runs: NodeFlowRunRecord[] = [],
): NodeFlowDocument {
  const document = documentWith(nodes, runs);
  document.timeline = timeline;
  return document;
}

function frozenVideoRun(
  nodeId: string,
  options: {
    duration?: number;
    status?: NodeFlowRunRecord["status"];
    results?: NodeFlowRunRecord["results"];
  } = {},
): NodeFlowRunRecord {
  const input = generateVideoSchema.parse({
    projectId: PROJECT_ID,
    prompt: `Prompt ${nodeId}`,
    ...(options.duration !== undefined && { duration: options.duration }),
  });
  return {
    id: crypto.randomUUID(),
    nodeId,
    inputs: [],
    taskId: null,
    status: options.status ?? "succeeded",
    results: options.results ?? [
      {
        mediaId: crypto.randomUUID(),
        url: `https://cdn.example.com/${nodeId}.mp4`,
        mediaType: "video",
      },
    ],
    error: null,
    request: { kind: "video", input },
  };
}

function videoMedia(id: string, url: string): NodeFlowMedia {
  return { id, url };
}

function assertValidDocument(document: NodeFlowDocument): void {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(
    parsed.success,
    parsed.success ? undefined : JSON.stringify(parsed.error.issues, null, 2),
  );
}

function planShotIds(document: NodeFlowDocument): string[] {
  return buildNodeFlowTimeline(document).shots.map((shot) => shot.nodeId);
}

function timelineShotIds(document: NodeFlowDocument): string[] {
  return document.timeline?.shots.map((shot) => shot.nodeId) ?? [];
}

function updatedShot(
  document: NodeFlowDocument,
  nodeId: string,
  patch: { trimStart?: number; trimEnd?: number },
) {
  const next = updateNodeFlowTimelineShot(document, nodeId, patch);
  assertValidDocument(next);
  const shot = buildNodeFlowTimeline(next).shots.find((entry) => entry.nodeId === nodeId);
  assert.ok(shot);
  return shot;
}

test("an empty canvas builds an empty cut timeline", () => {
  const plan = buildNodeFlowTimeline(createNodeFlowDocument());
  assert.deepEqual(plan, {
    shots: [],
    transition: "cut",
    totalSeconds: 0,
    audio: NODE_FLOW_MUSIC_DEFAULTS,
  });
});

test("video nodes default to canvas reading order (y, then x, then id)", () => {
  const document = documentWith([
    videoNode("bottom", { x: 100, y: 500 }),
    videoNode("top-right", { x: 700, y: 0 }),
    videoNode("top-left-b", { x: 100, y: 0 }),
    videoNode("top-left-a", { x: 100, y: 0 }),
    createNodeFlowNode("image", { x: 0, y: -500 }, { id: "image" }),
    createNodeFlowNode("text", { x: 0, y: -500 }, { id: "text", text: "Title" }),
    createNodeFlowNode("audio", { x: 0, y: -500 }, { id: "audio" }),
  ]);

  assert.deepEqual(planShotIds(document), ["top-left-a", "top-left-b", "top-right", "bottom"]);
});

test("the persisted shot order wins and remaining video nodes append in reading order", () => {
  const document = timelineDocument(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 0, y: 100 }),
      videoNode("c", { x: 0, y: 200 }),
    ],
    {
      shots: [{ nodeId: "c" }, { nodeId: "a" }],
      transition: "fade",
    },
  );

  const plan = buildNodeFlowTimeline(document);
  assert.deepEqual(
    plan.shots.map((shot) => shot.nodeId),
    ["c", "a", "b"],
  );
  assert.equal(plan.transition, "fade");
});

test("shot plan reports title, status, media fallback and frozen duration", () => {
  const primaryMedia = videoMedia("primary", "https://cdn.example.com/primary.mp4");
  const document = documentWith(
    [
      videoNode(
        "frozen",
        { x: 0, y: 0 },
        {
          title: "  Opening shot  ",
          media: primaryMedia,
          video: { ...BASE_VIDEO, duration: 4 },
        },
      ),
      videoNode("draft", { x: 0, y: 100 }, { video: { ...BASE_VIDEO, duration: 6 } }),
      videoNode("fallback", { x: 0, y: 200 }),
      createNodeFlowNode("video", { x: 0, y: 300 }, { id: "bare", title: "bare" }),
      videoNode("running", { x: 0, y: 400 }),
    ],
    [
      frozenVideoRun("frozen", {
        duration: 8,
        results: [
          {
            mediaId: crypto.randomUUID(),
            url: "https://cdn.example.com/frozen-take.mp4",
            mediaType: "video",
          },
        ],
      }),
      frozenVideoRun("fallback", {
        results: [
          {
            mediaId: crypto.randomUUID(),
            url: "https://cdn.example.com/fallback.mp4",
            mediaType: "video",
          },
        ],
      }),
      frozenVideoRun("running", { status: "running" }),
    ],
  );
  const plan = buildNodeFlowTimeline(document);
  const [frozen, draft, fallback, bare, running] = plan.shots;
  assert.ok(frozen && draft && fallback && bare && running);

  assert.equal(frozen.title, "Opening shot");
  assert.equal(frozen.status, "succeeded");
  assert.equal(frozen.mediaUrl, primaryMedia.url);
  assert.equal(frozen.sourceDuration, 8);
  assert.deepEqual([frozen.trimStart, frozen.trimEnd, frozen.duration], [0, 8, 8]);

  // No frozen run: the editable draft duration wins and there is no media to preview.
  assert.equal(draft.status, "idle");
  assert.equal(draft.mediaUrl, null);
  assert.equal(draft.sourceDuration, 6);
  assert.equal(draft.duration, 6);

  // The frozen duration wins over the draft; without node media the latest video result is used.
  assert.equal(fallback.sourceDuration, 5);
  assert.equal(fallback.mediaUrl, "https://cdn.example.com/fallback.mp4");
  // Without a frozen run or draft the timeline falls back to the shared default.
  assert.equal(bare.sourceDuration, NODE_FLOW_TIMELINE_DEFAULT_DURATION);
  assert.equal(running.status, "running");
});

test("persisted trims override defaults and drive durations and totalSeconds", () => {
  const document = timelineDocument(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 0, y: 100 }),
      videoNode("c", { x: 0, y: 200 }),
    ],
    {
      shots: [
        { nodeId: "a", trimStart: 1, trimEnd: 3 },
        { nodeId: "b", trimStart: 2 },
      ],
      transition: "cut",
    },
    [
      frozenVideoRun("a", { duration: 8 }),
      frozenVideoRun("b", { duration: 6 }),
      frozenVideoRun("c", { duration: 5 }),
    ],
  );

  const plan = buildNodeFlowTimeline(document);
  const [a, b, c] = plan.shots;
  assert.ok(a && b && c);
  assert.deepEqual([a.trimStart, a.trimEnd, a.duration], [1, 3, 2]);
  // A one-sided trim keeps the source duration as the end edge.
  assert.deepEqual([b.trimStart, b.trimEnd, b.duration], [2, 6, 4]);
  assert.deepEqual([c.trimStart, c.trimEnd, c.duration], [0, 5, 5]);
  assert.equal(plan.totalSeconds, 11);
});

test("a reversed persisted window degrades to zero duration instead of a negative one", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 })],
    { shots: [{ nodeId: "a", trimStart: 10, trimEnd: 5 }], transition: "cut" },
    [frozenVideoRun("a", { duration: 5 })],
  );

  const [shot] = buildNodeFlowTimeline(document).shots;
  assert.ok(shot);
  assert.equal(shot.trimStart, 10);
  assert.equal(shot.trimEnd, 5);
  assert.equal(shot.duration, 0);
});

test("writing a plan back preserves every graph slice by reference", () => {
  const document = documentWith(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    [frozenVideoRun("a")],
  );
  document.edges.push({ id: "edge", source: "a", target: "b" });
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.map((shot) =>
    shot.nodeId === "a"
      ? { ...shot, trimStart: 0.5, trimEnd: 2, duration: 1.5 }
      : { ...shot, trimStart: 0, trimEnd: 4, duration: 4 },
  );

  const next = withNodeFlowTimeline(document, { ...plan, shots });

  assert.equal(next.nodes, document.nodes);
  assert.equal(next.edges, document.edges);
  assert.equal(next.runs, document.runs);
  assert.equal(next.revision, document.revision);
  assert.equal(document.timeline, undefined, "the input document is not mutated");
  assert.deepEqual(next.timeline, {
    shots: [
      { nodeId: "a", trimStart: 0.5, trimEnd: 2 },
      { nodeId: "b", trimStart: 0, trimEnd: 4 },
    ],
    transition: "cut",
  });
  assertValidDocument(next);
});

test("move swaps neighbours, persists the order and respects boundaries", () => {
  const document = documentWith([
    videoNode("a", { x: 0, y: 0 }),
    videoNode("b", { x: 0, y: 100 }),
    videoNode("c", { x: 0, y: 200 }),
  ]);

  const movedDown = moveNodeFlowTimelineShot(document, "a", 1);
  assertValidDocument(movedDown);
  assert.deepEqual(timelineShotIds(movedDown), ["b", "a", "c"]);

  const movedUp = moveNodeFlowTimelineShot(movedDown, "c", -1);
  assertValidDocument(movedUp);
  assert.deepEqual(timelineShotIds(movedUp), ["b", "c", "a"]);

  assert.equal(moveNodeFlowTimelineShot(document, "a", -1), document);
  assert.equal(moveNodeFlowTimelineShot(document, "c", 1), document);
  assert.equal(moveNodeFlowTimelineShot(document, "missing", 1), document);
});

test("trim updates clamp start, minimum shot length and the end tolerance", () => {
  const document = documentWith(
    [videoNode("a", { x: 0, y: 0 })],
    [frozenVideoRun("a", { duration: 5 })],
  );

  assert.deepEqual(
    [
      updatedShot(document, "a", { trimStart: -2 }).trimStart,
      updatedShot(document, "a", { trimStart: -2 }).trimEnd,
    ],
    [0, 5],
  );

  const extended = updatedShot(document, "a", { trimEnd: 99 });
  assert.deepEqual([extended.trimStart, extended.trimEnd], [0, 5.5]);

  const collapsed = updatedShot(document, "a", { trimEnd: 0.1 });
  assert.deepEqual([collapsed.trimStart, collapsed.trimEnd], [0, 0 + 0.2]);

  const lateStart = updatedShot(document, "a", { trimStart: 4.9 });
  assert.equal(lateStart.trimStart, 4.9);
  assert.ok(Math.abs(lateStart.trimEnd - (4.9 + 0.2)) < 1e-9);

  const pastEnd = updatedShot(document, "a", { trimStart: 99 });
  assert.deepEqual([pastEnd.trimStart, pastEnd.trimEnd], [5, 5.2]);

  // Non-finite patches are ignored rather than persisted.
  const ignored = updatedShot(document, "a", { trimStart: Number.NaN });
  assert.deepEqual([ignored.trimStart, ignored.trimEnd], [0, 5]);

  assert.equal(updateNodeFlowTimelineShot(document, "missing", { trimStart: 1 }), document);
});

test("update writes an explicit timeline for a document that had none", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 100 }), videoNode("b", { x: 0, y: 0 })]);
  const next = updateNodeFlowTimelineShot(document, "a", { trimStart: 1 });
  assertValidDocument(next);
  assert.deepEqual(timelineShotIds(next), ["b", "a"]);
  assert.equal(next.timeline?.shots.find((shot) => shot.nodeId === "a")?.trimStart, 1);
  assert.equal(document.timeline, undefined);
});

test("the transition setter persists cut and fade while keeping order and trims", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);

  const faded = setNodeFlowTimelineTransition(document, "fade");
  assertValidDocument(faded);
  assert.equal(faded.timeline?.transition, "fade");
  assert.deepEqual(timelineShotIds(faded), ["a", "b"]);
  assert.deepEqual(
    faded.timeline?.shots.map((shot) => [shot.trimStart, shot.trimEnd]),
    [
      [0, 4],
      [0, 4],
    ],
  );

  const cut = setNodeFlowTimelineTransition(faded, "cut");
  assert.equal(cut.timeline?.transition, "cut");
  assert.equal(setNodeFlowTimelineTransition(cut, "cut"), cut);
});

test("normalize lazily persists defaults, appends missing nodes and is idempotent", () => {
  const shuffled = documentWith([
    videoNode("bottom", { x: 100, y: 500 }),
    videoNode("top", { x: 100, y: 0 }),
    videoNode("right", { x: 700, y: 0 }),
  ]);

  const normalized = normalizeNodeFlowTimeline(shuffled);
  assertValidDocument(normalized);
  assert.equal(shuffled.timeline, undefined);
  assert.deepEqual(timelineShotIds(normalized), ["top", "right", "bottom"]);
  assert.equal(normalized.timeline?.transition, "cut");
  assert.deepEqual(
    normalized.timeline?.shots.map((shot) => [shot.trimStart, shot.trimEnd]),
    [
      [0, 4],
      [0, 4],
      [0, 4],
    ],
  );
  assert.equal(normalizeNodeFlowTimeline(normalized), normalized);

  const partial = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    { shots: [{ nodeId: "b", trimStart: 1 }], transition: "fade" },
  );
  const completed = normalizeNodeFlowTimeline(partial);
  assertValidDocument(completed);
  assert.deepEqual(timelineShotIds(completed), ["b", "a"]);
  assert.equal(completed.timeline?.transition, "fade");
  assert.deepEqual(completed.timeline?.shots, [
    { nodeId: "b", trimStart: 1, trimEnd: 4 },
    { nodeId: "a", trimStart: 0, trimEnd: 4 },
  ]);
});

test("documents without video nodes never carry a timeline field", () => {
  const empty = createNodeFlowDocument();
  assert.equal(normalizeNodeFlowTimeline(empty), empty);
  assert.equal(withNodeFlowTimeline(empty, buildNodeFlowTimeline(empty)), empty);
  assert.equal(moveNodeFlowTimelineShot(empty, "missing", 1), empty);
  assert.equal(updateNodeFlowTimelineShot(empty, "missing", { trimStart: 1 }), empty);
  assert.equal("timeline" in setNodeFlowTimelineTransition(empty, "fade"), false);

  // A stale timeline that references a deleted/non-video node is stripped on the next write.
  const stale = documentWith([createNodeFlowNode("image", { x: 0, y: 0 }, { id: "still" })]);
  stale.timeline = { shots: [{ nodeId: "still" }], transition: "fade" };
  const next = normalizeNodeFlowTimeline(stale);
  assert.equal("timeline" in next, false);
  assertValidDocument(next);
});

test("every mutation output validates against the shared document schema", () => {
  const document = documentWith(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 100, y: 0 }),
      createNodeFlowNode("text", { x: 0, y: 200 }, { id: "text", text: "Intertitle" }),
    ],
    [frozenVideoRun("a", { duration: 6 })],
  );
  const plan = buildNodeFlowTimeline(document);
  const outputs = [
    normalizeNodeFlowTimeline(document),
    withNodeFlowTimeline(document, plan),
    moveNodeFlowTimelineShot(document, "a", 1),
    updateNodeFlowTimelineShot(document, "a", { trimStart: 0.5, trimEnd: 2 }),
    setNodeFlowTimelineTransition(document, "fade"),
  ];
  for (const output of outputs) assertValidDocument(output);
});

test("pruning deleted nodes drops their shots and keeps survivors' order and trims", () => {
  const document = timelineDocument(
    [
      videoNode("a", { x: 0, y: 0 }),
      videoNode("b", { x: 0, y: 100 }),
      videoNode("c", { x: 0, y: 200 }),
      videoNode("unlisted", { x: 0, y: 300 }),
    ],
    {
      shots: [{ nodeId: "c" }, { nodeId: "a", trimStart: 1, trimEnd: 3 }, { nodeId: "b" }],
      transition: "fade",
    },
  );

  const next = withoutNodeFlowTimelineShots(document, ["c"]);
  assertValidDocument(next);
  assert.deepEqual(next.timeline, {
    shots: [{ nodeId: "a", trimStart: 1, trimEnd: 3 }, { nodeId: "b" }],
    transition: "fade",
  });
  // The input document is not mutated.
  assert.deepEqual(
    document.timeline?.shots.map((shot) => shot.nodeId),
    ["c", "a", "b"],
  );

  // Deleting a video node that is not referenced by the timeline changes nothing.
  const unreferenced = withoutNodeFlowTimelineShots(next, new Set(["unlisted"]));
  assert.equal(unreferenced, next);
  assertValidDocument(unreferenced);
});

test("pruning with no matching removal returns the same document reference", () => {
  const withTimeline = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    { shots: [{ nodeId: "a" }], transition: "cut" },
  );
  for (const removed of [[], ["b"], ["missing"], new Set<string>()]) {
    assert.equal(withoutNodeFlowTimelineShots(withTimeline, removed), withTimeline);
  }
  const withoutTimeline = documentWith([videoNode("a", { x: 0, y: 0 })]);
  assert.equal(withoutNodeFlowTimelineShots(withoutTimeline, ["a"]), withoutTimeline);
});

test("removing every timeline shot drops the timeline field", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    { shots: [{ nodeId: "a" }, { nodeId: "b" }], transition: "fade" },
  );

  const next = withoutNodeFlowTimelineShots(document, ["a", "b"]);
  assert.equal("timeline" in next, false);
  assertValidDocument(next);
  assert.equal(document.timeline?.shots.length, 2, "the input document is not mutated");
});

test("pruning also repairs already-dangling or non-video timeline shots", () => {
  const document = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a" }, { nodeId: "deleted" }],
    transition: "cut",
  });

  // Simulates a document that was saved/edited while the timeline was stale.
  const next = withoutNodeFlowTimelineShots(document, []);
  assertValidDocument(next);
  assert.deepEqual(next.timeline, { shots: [{ nodeId: "a" }], transition: "cut" });
});

function assertClose(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not close to ${expected}`);
}

function subtitlePlan(shots: Array<Partial<NodeFlowTimelineShotPlan>>): NodeFlowTimelinePlan {
  const planShots: NodeFlowTimelineShotPlan[] = shots.map((shot, index) => ({
    nodeId: `shot-${index}`,
    title: "",
    mediaUrl: null,
    sourceDuration: 5,
    trimStart: 0,
    trimEnd: 1,
    duration: 1,
    status: "succeeded",
    narration: "",
    voiceoverUrl: null,
    voiceoverName: null,
    shotSize: null,
    dialogue: "",
    ...shot,
  }));
  return {
    shots: planShots,
    transition: "cut",
    totalSeconds: planShots.reduce((total, shot) => total + shot.duration, 0),
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
  };
}

test("narration defaults to an empty string and reads persisted trimmed text", () => {
  const bare = documentWith([videoNode("a", { x: 0, y: 0 })]);
  assert.equal(buildNodeFlowTimeline(bare).shots[0]?.narration, "");

  const narrated = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a", narration: "  Opening line  " }],
    transition: "cut",
  });
  assert.equal(buildNodeFlowTimeline(narrated).shots[0]?.narration, "Opening line");

  const whitespace = timelineDocument([videoNode("a", { x: 0, y: 0 })], {
    shots: [{ nodeId: "a", narration: "   " }],
    transition: "cut",
  });
  assert.equal(buildNodeFlowTimeline(whitespace).shots[0]?.narration, "");
});

test("update persists trimmed, truncated and cleared narration without mutating input", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);

  const narrated = updateNodeFlowTimelineShot(document, "a", { narration: "  First line  " });
  assertValidDocument(narrated);
  assert.deepEqual(narrated.timeline?.shots, [
    { nodeId: "a", trimStart: 0, trimEnd: 4, narration: "First line" },
    { nodeId: "b", trimStart: 0, trimEnd: 4 },
  ]);
  assert.equal(document.timeline, undefined, "the input document is not mutated");

  // Trimming the same shot later keeps its narration.
  const trimmed = updateNodeFlowTimelineShot(narrated, "a", { trimStart: 0.5 });
  assertValidDocument(trimmed);
  assert.equal(
    buildNodeFlowTimeline(trimmed).shots.find((shot) => shot.nodeId === "a")?.narration,
    "First line",
  );

  const long = updateNodeFlowTimelineShot(narrated, "a", { narration: "x".repeat(350) });
  assertValidDocument(long);
  assert.equal(long.timeline?.shots[0]?.narration?.length, 300);

  // Clearing (empty after trim) removes the field instead of persisting an empty string.
  const cleared = updateNodeFlowTimelineShot(long, "a", { narration: "   " });
  assertValidDocument(cleared);
  assert.equal("narration" in (cleared.timeline?.shots[0] ?? {}), false);
  assert.equal(buildNodeFlowTimeline(cleared).shots[0]?.narration, "");

  // Non-string runtime patches are ignored, and an unchanged plan keeps the document reference.
  assert.equal(
    updateNodeFlowTimelineShot(narrated, "a", {
      narration: 42 as unknown as string,
    }),
    narrated,
  );
  assert.equal(updateNodeFlowTimelineShot(narrated, "missing", { narration: "Ignored" }), narrated);
});

test("write-back keeps only non-empty trimmed narration and caps it at 300 characters", () => {
  const document = documentWith([videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })]);
  const plan = buildNodeFlowTimeline(document);
  const shots = plan.shots.map((shot, index) => ({
    ...shot,
    narration: index === 0 ? "  Narrated shot  " : "   ",
  }));

  const next = withNodeFlowTimeline(document, { ...plan, shots });
  assertValidDocument(next);
  assert.deepEqual(next.timeline?.shots[0], {
    nodeId: "a",
    trimStart: 0,
    trimEnd: 4,
    narration: "Narrated shot",
  });
  assert.equal("narration" in (next.timeline?.shots[1] ?? {}), false);

  const capped = withNodeFlowTimeline(document, {
    ...plan,
    shots: plan.shots.map((shot) => ({ ...shot, narration: "y".repeat(350) })),
  });
  assertValidDocument(capped);
  assert.equal(capped.timeline?.shots[0]?.narration?.length, 300);
});

test("subtitle cues accumulate trimmed durations and handle short shots and empty narration", () => {
  const plan = subtitlePlan([
    { trimStart: 0.25, trimEnd: 2.75, duration: 2.5, narration: "Opening" },
    { trimStart: 0, trimEnd: 0.4, duration: 0.4, narration: "Quick cut" },
    { trimStart: 1, trimEnd: 4, duration: 3, narration: "" },
    { trimStart: 0.25, trimEnd: 3.25, duration: 3, narration: "  Later  " },
  ]);
  const cues = getNodeFlowTimelineSubtitleCues(plan);

  assert.deepEqual(
    cues.map((cue) => [cue.shotIndex, cue.text]),
    [
      [0, "Opening"],
      [1, "Quick cut"],
      [3, "Later"],
    ],
  );
  const [opening, quick, later] = cues;
  assert.ok(opening && quick && later);

  // Normal window: shotStart + 0.2 → shotEnd - 0.15.
  assertClose(opening.startSeconds, 0.2);
  assertClose(opening.endSeconds, 2.5 - 0.15);

  // A 0.4 s shot is too short for the inside window, so the cue covers the whole shot.
  assertClose(quick.startSeconds, 2.5);
  assertClose(quick.endSeconds, 2.5 + 0.4);

  // The un-narrated third shot still advances the clock (0.4 s without narration).
  assertClose(later.startSeconds, 2.5 + 0.4 + 3 + 0.2);
  assertClose(later.endSeconds, 2.5 + 0.4 + 3 + 3 - 0.15);
});

test("subtitle cues follow narration persisted on the document plan", () => {
  const document = timelineDocument(
    [videoNode("a", { x: 0, y: 0 }), videoNode("b", { x: 0, y: 100 })],
    {
      shots: [
        { nodeId: "a", trimStart: 0, trimEnd: 2, narration: "First" },
        { nodeId: "b", trimStart: 0, trimEnd: 0.5, narration: "Second" },
      ],
      transition: "cut",
    },
    [frozenVideoRun("a", { duration: 5 }), frozenVideoRun("b", { duration: 5 })],
  );

  const cues = getNodeFlowTimelineSubtitleCues(buildNodeFlowTimeline(document));
  assert.deepEqual(
    cues.map((cue) => [cue.shotIndex, cue.text]),
    [
      [0, "First"],
      [1, "Second"],
    ],
  );
  assertClose(cues[0]?.startSeconds ?? -1, 0.2);
  assertClose(cues[0]?.endSeconds ?? -1, 2 - 0.15);
  assertClose(cues[1]?.startSeconds ?? -1, 2);
  assertClose(cues[1]?.endSeconds ?? -1, 2.5);
});

test("buildNodeFlowSrt renders rounded standard blocks with folded line breaks", () => {
  const plan = subtitlePlan([
    { trimStart: 0, trimEnd: 1.1495, duration: 1.1495, narration: " Hello " },
    { trimStart: 0, trimEnd: 2.0005, duration: 2.0005, narration: "World\nagain" },
    { trimStart: 0, trimEnd: 0.4, duration: 0.4, narration: "Short" },
  ]);

  // Cue 1 end rounds 999.5 ms → 00:00:01,000 (millisecond carry), cue 2 start 1349.5 → 1,350.
  assert.equal(
    buildNodeFlowSrt(plan),
    "1\n00:00:00,200 --> 00:00:01,000\nHello\n\n2\n00:00:01,350 --> 00:00:03,000\nWorld again\n\n3\n00:00:03,150 --> 00:00:03,550\nShort\n",
  );

  assert.equal(
    buildNodeFlowSrt(subtitlePlan([{ trimStart: 0, trimEnd: 2, duration: 2, narration: "   " }])),
    "",
  );
  assert.equal(buildNodeFlowSrt(subtitlePlan([])), "");
});
