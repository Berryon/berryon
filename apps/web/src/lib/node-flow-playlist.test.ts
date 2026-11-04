import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPlaylistClip,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode, getNodeFlowNodeSize } from "./node-flow.ts";
import {
  buildNodeFlowPlaylistPlan,
  createNodeFlowPlaylist,
  getNodeFlowPlaylistClips,
  getNodeFlowPlaylistSummary,
  isNodeFlowPlaylistNode,
  moveNodeFlowPlaylistClip,
  removeNodeFlowPlaylistClip,
  setNodeFlowPlaylistClipTrim,
  splitNodeFlowPlaylistClip,
} from "./node-flow-playlist.ts";
import { NODE_FLOW_MUSIC_DEFAULTS } from "./node-flow-timeline.ts";

/** P0 playlist node (ReferenceApp D08): schema, pure model mutations and export plan. */

const URL_A = "https://cdn.example.com/clip-a.mp4";
const URL_B = "https://cdn.example.com/clip-b.mp4";

function videoNode(
  id: string,
  options: {
    mediaUrl?: string | null;
    title?: string;
    duration?: number;
    position?: { x: number; y: number };
  } = {},
): NodeFlowNode {
  const node = createNodeFlowNode("video", options.position ?? { x: 0, y: 0 }, {
    id,
    title: options.title ?? id,
    prompt: `Prompt ${id}`,
    video: {
      model: "veo-3.1-fast-generate-preview",
      mode: "text",
      duration: options.duration ?? 4,
      aspectRatio: "16:9",
    },
  });
  if (options.mediaUrl) node.media = { id: `media-${id}`, url: options.mediaUrl };
  return node;
}

function imageNode(id: string): NodeFlowNode {
  return createNodeFlowNode("image", { x: 0, y: 0 }, { id, title: id });
}

function playlistNode(id: string, clips: NodeFlowPlaylistClip[], title = "List"): NodeFlowNode {
  return {
    id,
    type: "playlist",
    position: { x: 1000, y: 0 },
    title,
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
    playlist: { clips },
  };
}

function documentWith(nodes: NodeFlowNode[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

function assertValidDocument(document: NodeFlowDocument): void {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  assert.ok(
    parsed.success,
    parsed.success ? undefined : JSON.stringify(parsed.error.issues, null, 2),
  );
}

function playlistOf(document: NodeFlowDocument, playlistId: string) {
  const node = document.nodes.find((entry) => entry.id === playlistId);
  assert.ok(node && isNodeFlowPlaylistNode(node));
  return node;
}

function clipsOf(document: NodeFlowDocument, playlistId: string): NodeFlowPlaylistClip[] {
  return playlistOf(document, playlistId).playlist.clips.map((clip) => ({ ...clip }));
}

function freshDocument(): NodeFlowDocument {
  return documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8 }),
    videoNode("b", { mediaUrl: URL_B, duration: 5 }),
  ]);
}

function createdPlaylist(): { document: NodeFlowDocument; playlistId: string } {
  const document = freshDocument();
  const created = createNodeFlowPlaylist(document, ["a", "b"], { id: "pl", title: "Cut" });
  assert.ok(created.playlistId);
  return { document: created.document, playlistId: created.playlistId };
}

test("schema accepts playlist nodes and rejects malformed clips while keeping old docs valid", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A }),
    playlistNode("pl", [
      { nodeId: "a", trimStart: 0, trimEnd: 2 },
      { nodeId: "a", trimStart: 2.5, trimEnd: 4 },
    ]),
  ]);
  assertValidDocument(document);
  assert.deepEqual(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document))), document);

  // Old documents without any playlist field are untouched.
  const legacy = documentWith([videoNode("a", { mediaUrl: URL_A }), imageNode("img")]);
  assertValidDocument(legacy);

  const invalidClips: unknown[] = [
    [{ nodeId: "a", trimStart: 2, trimEnd: 2 }],
    [{ nodeId: "a", trimStart: 3, trimEnd: 2 }],
    [{ nodeId: "a", trimStart: -1, trimEnd: 2 }],
    [{ nodeId: "a", trimStart: 0, trimEnd: 0 }],
    [{ nodeId: "a", trimStart: 0, trimEnd: 2, extra: true }],
    Array.from({ length: 101 }, () => ({ nodeId: "a", trimStart: 0, trimEnd: 1 })),
  ];
  for (const clips of invalidClips) {
    const invalid = documentWith([
      videoNode("a", { mediaUrl: URL_A }),
      playlistNode("pl", clips as never),
    ]);
    assert.equal(nodeFlowDocumentSchema.safeParse(invalid).success, false);
  }
  const invalidPlaylistField = documentWith([
    videoNode("a", { mediaUrl: URL_A }),
    { ...playlistNode("pl", []), playlist: { clips: [], extra: true } } as NodeFlowNode,
  ]);
  assert.equal(nodeFlowDocumentSchema.safeParse(invalidPlaylistField).success, false);
});

test("isNodeFlowPlaylistNode recognizes only playlist nodes with clips", () => {
  const document = documentWith([
    playlistNode("pl", [{ nodeId: "a", trimStart: 0, trimEnd: 1 }]),
    videoNode("a", { mediaUrl: URL_A }),
  ]);
  assert.equal(isNodeFlowPlaylistNode(document.nodes[0]!), true);
  assert.equal(isNodeFlowPlaylistNode(document.nodes[1]!), false);
  const bare = { ...playlistNode("pl2", []), playlist: undefined } as NodeFlowNode;
  assert.equal(isNodeFlowPlaylistNode(bare), false);
});

test("create filters, dedupes, defaults trims and places the node right of the sources", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8, position: { x: 0, y: 0 } }),
    videoNode("b", { mediaUrl: URL_B, duration: 5, position: { x: 500, y: 300 } }),
    videoNode("no-media", { duration: 4 }),
    videoNode("no-url", { mediaUrl: null }),
    imageNode("img"),
  ]);
  const before = JSON.stringify(document);

  const created = createNodeFlowPlaylist(
    document,
    ["b", "img", "a", "missing", "no-media", "no-url", "b"],
    {
      id: "pl",
    },
  );
  assert.equal(created.playlistId, "pl");
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  const playlist = playlistOf(created.document, "pl");
  assert.equal(playlist.type, "playlist");
  assert.equal(playlist.title, "Playlist");
  assert.equal(playlist.media, null);
  assert.deepEqual(playlist.draft, { prompt: "", count: 1 });
  assert.equal(playlist.origin, null);
  assert.deepEqual(playlist.playlist.clips, [
    { nodeId: "b", trimStart: 0, trimEnd: 5 },
    { nodeId: "a", trimStart: 0, trimEnd: 8 },
  ]);

  // Position sits to the right of the source bounding box, aligned to its top.
  const aSize = getNodeFlowNodeSize(document.nodes[0]!);
  const bSize = getNodeFlowNodeSize(document.nodes[1]!);
  const expectedX = Math.max(0 + aSize.width, 500 + bSize.width) + 80;
  assert.deepEqual(playlist.position, { x: expectedX, y: 0 });
  assertValidDocument(created.document);
});

test("create honors explicit options and returns the input when nothing qualifies", () => {
  const document = freshDocument();
  const created = createNodeFlowPlaylist(document, ["a"], {
    id: "custom",
    title: "Story reel",
    position: { x: 42, y: 7 },
  });
  assert.equal(created.playlistId, "custom");
  const playlist = playlistOf(created.document, "custom");
  assert.equal(playlist.title, "Story reel");
  assert.deepEqual(playlist.position, { x: 42, y: 7 });

  const none = createNodeFlowPlaylist(document, ["missing", "img", "no-media"]);
  assert.deepEqual(none, { document, playlistId: null });

  // A video node without a video draft still falls back to a 5s source duration.
  const bare = documentWith([
    createNodeFlowNode("video", { x: 0, y: 0 }, { id: "bare", prompt: "P" }),
  ]);
  bare.nodes[0]!.media = { id: "bare-media", url: URL_A };
  const fallback = createNodeFlowPlaylist(bare, ["bare"]);
  assert.equal(fallback.playlistId === null, false);
  assert.deepEqual(clipsOf(fallback.document, fallback.playlistId!), [
    { nodeId: "bare", trimStart: 0, trimEnd: 5 },
  ]);
});

test("clip views resolve titles, urls and source durations and skip dangling clips", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8, title: "  Opening  " }),
    videoNode("b", { mediaUrl: null, title: "No media" }),
    playlistNode("pl", [
      { nodeId: "a", trimStart: 1, trimEnd: 3 },
      { nodeId: "missing", trimStart: 0, trimEnd: 1 },
      { nodeId: "b", trimStart: 0, trimEnd: 1 },
      { nodeId: "a", trimStart: 3, trimEnd: 4 },
    ]),
  ]);
  const clips = getNodeFlowPlaylistClips(document, "pl");
  assert.deepEqual(clips, [
    { index: 0, nodeId: "a", title: "Opening", url: URL_A, trimStart: 1, trimEnd: 3, duration: 8 },
    { index: 3, nodeId: "a", title: "Opening", url: URL_A, trimStart: 3, trimEnd: 4, duration: 8 },
  ]);
  assert.deepEqual(getNodeFlowPlaylistClips(document, "missing"), []);
});

test("summary counts total clips, valid seconds and dangling references", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8 }),
    playlistNode("pl", [
      { nodeId: "a", trimStart: 1, trimEnd: 3 },
      { nodeId: "missing", trimStart: 0, trimEnd: 4 },
      { nodeId: "a", trimStart: 4, trimEnd: 7 },
    ]),
  ]);
  assert.deepEqual(getNodeFlowPlaylistSummary(document, "pl"), {
    clipCount: 3,
    totalSeconds: 5,
    missingClipCount: 1,
  });
  assert.deepEqual(getNodeFlowPlaylistSummary(document, "missing"), {
    clipCount: 0,
    totalSeconds: 0,
    missingClipCount: 0,
  });
});

test("move reorders clips and no-ops for invalid indices", () => {
  const { document, playlistId } = createdPlaylist();
  const before = JSON.stringify(document);
  const moved = moveNodeFlowPlaylistClip(document, playlistId, 0, 1);
  assert.deepEqual(
    clipsOf(moved, playlistId).map((clip) => clip.nodeId),
    ["b", "a"],
  );
  assertValidDocument(moved);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  assert.equal(moveNodeFlowPlaylistClip(document, playlistId, 1, 1), document);
  assert.equal(moveNodeFlowPlaylistClip(document, playlistId, -1, 1), document);
  assert.equal(moveNodeFlowPlaylistClip(document, playlistId, 0, 5), document);
  assert.equal(moveNodeFlowPlaylistClip(document, playlistId, 0.5, 1), document);
  assert.equal(moveNodeFlowPlaylistClip(document, "missing", 0, 1), document);
});

test("remove drops one clip and keeps the document schema valid", () => {
  const { document, playlistId } = createdPlaylist();
  const removed = removeNodeFlowPlaylistClip(document, playlistId, 0);
  assert.deepEqual(clipsOf(removed, playlistId), [{ nodeId: "b", trimStart: 0, trimEnd: 5 }]);
  assertValidDocument(removed);

  const empty = removeNodeFlowPlaylistClip(removed, playlistId, 0);
  assert.deepEqual(clipsOf(empty, playlistId), []);
  assertValidDocument(empty);
  assert.notEqual(empty, removed);

  assert.equal(removeNodeFlowPlaylistClip(removed, playlistId, 2), removed);
  assert.equal(removeNodeFlowPlaylistClip(removed, playlistId, -1), removed);
  assert.equal(removeNodeFlowPlaylistClip(document, "missing", 0), document);
});

test("trim clamps to the source duration and keeps a minimum 0.5s window", () => {
  const { document, playlistId } = createdPlaylist();
  const before = JSON.stringify(document);

  const extended = setNodeFlowPlaylistClipTrim(document, playlistId, 0, 1, 99);
  assert.deepEqual(clipsOf(extended, playlistId)[0], { nodeId: "a", trimStart: 1, trimEnd: 8 });
  assertValidDocument(extended);

  const minimum = setNodeFlowPlaylistClipTrim(document, playlistId, 0, 1, 1.2);
  assert.deepEqual(clipsOf(minimum, playlistId)[0], { nodeId: "a", trimStart: 1, trimEnd: 1.5 });
  assertValidDocument(minimum);

  // Same window and invalid inputs are no-ops by reference.
  assert.equal(setNodeFlowPlaylistClipTrim(document, playlistId, 0, 0, 8), document);
  assert.equal(setNodeFlowPlaylistClipTrim(document, playlistId, 0, Number.NaN, 3), document);
  assert.equal(
    setNodeFlowPlaylistClipTrim(document, playlistId, 0, -1, Number.POSITIVE_INFINITY),
    document,
  );
  assert.equal(setNodeFlowPlaylistClipTrim(document, playlistId, 0, 0, 0), document);
  assert.equal(setNodeFlowPlaylistClipTrim(document, playlistId, 0, 8, 8), document);
  assert.equal(setNodeFlowPlaylistClipTrim(document, playlistId, 5, 0, 2), document);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
});

test("split cuts one clip into two consecutive clips at a valid time", () => {
  const { document, playlistId } = createdPlaylist();
  const before = JSON.stringify(document);
  const split = splitNodeFlowPlaylistClip(document, playlistId, 0, 3);
  assert.deepEqual(clipsOf(split, playlistId), [
    { nodeId: "a", trimStart: 0, trimEnd: 3 },
    { nodeId: "a", trimStart: 3, trimEnd: 8 },
    { nodeId: "b", trimStart: 0, trimEnd: 5 },
  ]);
  assertValidDocument(split);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");

  // Splitting the last clip keeps it at the end.
  const last = splitNodeFlowPlaylistClip(document, playlistId, 1, 2);
  assert.deepEqual(
    clipsOf(last, playlistId).map((clip) => clip.nodeId),
    ["a", "b", "b"],
  );

  // Both halves must keep at least 0.5s and the time must be finite.
  assert.equal(splitNodeFlowPlaylistClip(document, playlistId, 0, 0.2), document);
  assert.equal(splitNodeFlowPlaylistClip(document, playlistId, 0, 7.8), document);
  assert.equal(splitNodeFlowPlaylistClip(document, playlistId, 0, Number.NaN), document);
  assert.equal(splitNodeFlowPlaylistClip(document, playlistId, 9, 2), document);
  assert.equal(splitNodeFlowPlaylistClip(document, "missing", 0, 2), document);
});

test("plan converts clip order and trims into an exporter-ready timeline plan", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8, title: "  Opening  " }),
    videoNode("b", { mediaUrl: URL_B, duration: 5 }),
    playlistNode("pl", [
      { nodeId: "b", trimStart: 1, trimEnd: 3 },
      { nodeId: "missing", trimStart: 0, trimEnd: 2 },
      { nodeId: "a", trimStart: 2, trimEnd: 7.5 },
    ]),
  ]);
  const plan = buildNodeFlowPlaylistPlan(document, "pl");
  assert.ok(plan);
  assert.equal(plan.transition, "cut");
  assert.deepEqual(plan.audio, NODE_FLOW_MUSIC_DEFAULTS);
  assert.equal(plan.totalSeconds, 7.5);
  assert.deepEqual(
    plan.shots.map((shot) => [
      shot.nodeId,
      shot.title,
      shot.mediaUrl,
      shot.trimStart,
      shot.trimEnd,
      shot.duration,
    ]),
    [
      ["b", "b", URL_B, 1, 3, 2],
      ["a", "Opening", URL_A, 2, 7.5, 5.5],
    ],
  );
  for (const shot of plan.shots) {
    assert.equal(shot.narration, "");
    assert.equal(shot.voiceoverUrl, null);
    assert.equal(shot.voiceoverName, null);
    assert.equal(shot.shotSize, null);
    assert.equal(shot.dialogue, "");
    assert.equal(shot.sourceDuration, shot.nodeId === "b" ? 5 : 8);
  }
  assert.equal(buildNodeFlowPlaylistPlan(document, "missing"), null);

  const onlyDangling = documentWith([
    videoNode("a", { mediaUrl: null }),
    playlistNode("pl2", [{ nodeId: "a", trimStart: 0, trimEnd: 1 }]),
  ]);
  assert.equal(buildNodeFlowPlaylistPlan(onlyDangling, "pl2"), null);
});

test("plan keeps duplicated source clips after a split", () => {
  const { document, playlistId } = createdPlaylist();
  const split = splitNodeFlowPlaylistClip(document, playlistId, 0, 3);
  const plan = buildNodeFlowPlaylistPlan(split, playlistId);
  assert.ok(plan);
  assert.deepEqual(
    plan.shots.map((shot) => [shot.nodeId, shot.trimStart, shot.trimEnd, shot.duration]),
    [
      ["a", 0, 3, 3],
      ["a", 3, 8, 5],
      ["b", 0, 5, 5],
    ],
  );
  assert.equal(plan.totalSeconds, 13);
});

test("every mutation output is schema valid, immutable and no-op friendly", () => {
  const { document, playlistId } = createdPlaylist();
  const before = JSON.stringify(document);
  const outputs = [
    moveNodeFlowPlaylistClip(document, playlistId, 0, 1),
    removeNodeFlowPlaylistClip(document, playlistId, 0),
    setNodeFlowPlaylistClipTrim(document, playlistId, 0, 1, 2),
    splitNodeFlowPlaylistClip(document, playlistId, 0, 2),
  ];
  for (const output of outputs) {
    assertValidDocument(output);
    assert.notEqual(output, document);
  }
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
  const plan = buildNodeFlowPlaylistPlan(document, playlistId);
  assert.ok(plan);
  assert.equal(plan.totalSeconds, 13);
});
