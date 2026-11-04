import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowPlaylistClip,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  addNodeFlowPlaylistClips,
  createNodeFlowPlaylist,
  getNodeFlowPlaylistClips,
  getNodeFlowPlaylistOriginalMedia,
  isNodeFlowPlaylistNode,
  replaceNodeFlowPlaylistClip,
  setNodeFlowPlaylistClipTrim,
  splitNodeFlowPlaylistClip,
} from "./node-flow-playlist.ts";

/** Playlist parity slice: append/replace clips after creation + unique original-media list. */

const URL_A = "https://cdn.example.com/clip-a.mp4";
const URL_B = "https://cdn.example.com/clip-b.mp4";
const URL_C = "https://cdn.example.com/clip-c.mp4";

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

function playlistNode(id: string, clips: NodeFlowPlaylistClip[]): NodeFlowNode {
  return {
    id,
    type: "playlist",
    position: { x: 1000, y: 0 },
    title: "List",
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

function clipsOf(document: NodeFlowDocument, playlistId: string): NodeFlowPlaylistClip[] {
  const node = document.nodes.find((entry) => entry.id === playlistId);
  assert.ok(node && isNodeFlowPlaylistNode(node));
  return node.playlist.clips.map((clip) => ({ ...clip }));
}

function sourceDocument(): NodeFlowDocument {
  return documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8 }),
    videoNode("b", { mediaUrl: URL_B, duration: 5 }),
    videoNode("c", { mediaUrl: URL_C, duration: 6 }),
    videoNode("no-media", { duration: 4 }),
    videoNode("no-url", { mediaUrl: null }),
    imageNode("img"),
  ]);
}

function createdPlaylist(sourceIds: string[] = ["a"]): {
  document: NodeFlowDocument;
  playlistId: string;
} {
  const created = createNodeFlowPlaylist(sourceDocument(), sourceIds, { id: "pl" });
  assert.ok(created.playlistId);
  return { document: created.document, playlistId: created.playlistId };
}

test("add appends eligible sources in order, dedupes and defaults full-length trims", () => {
  const { document, playlistId } = createdPlaylist(["a"]);
  const before = JSON.stringify(document);

  const next = addNodeFlowPlaylistClips(document, playlistId, [
    "b",
    "b",
    "a",
    "c",
    "missing",
    "no-media",
    "no-url",
    "img",
  ]);
  assertValidDocument(next);
  assert.deepEqual(clipsOf(next, playlistId), [
    { nodeId: "a", trimStart: 0, trimEnd: 8 },
    { nodeId: "b", trimStart: 0, trimEnd: 5 },
    { nodeId: "c", trimStart: 0, trimEnd: 6 },
  ]);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
  assert.deepEqual(
    getNodeFlowPlaylistClips(next, playlistId).map((clip) => clip.index),
    [0, 1, 2],
  );
});

test("add is a no-op by reference when nothing new qualifies", () => {
  const { document, playlistId } = createdPlaylist(["a", "b"]);
  assert.equal(addNodeFlowPlaylistClips(document, playlistId, []), document);
  assert.equal(addNodeFlowPlaylistClips(document, playlistId, ["a", "b"]), document);
  assert.equal(
    addNodeFlowPlaylistClips(document, playlistId, ["missing", "no-media", "no-url", "img"]),
    document,
  );
  assert.equal(addNodeFlowPlaylistClips(document, "missing", ["c"]), document);

  // A non-playlist node with the requested id is invalid too.
  const notPlaylist = documentWith([videoNode("pl", { mediaUrl: URL_A }), videoNode("x")]);
  assert.equal(addNodeFlowPlaylistClips(notPlaylist, "pl", ["x"]), notPlaylist);
});

test("add treats sources already used by a split clip as present", () => {
  const { document, playlistId } = createdPlaylist(["a", "b"]);
  const split = splitNodeFlowPlaylistClip(document, playlistId, 0, 4);
  assert.deepEqual(
    clipsOf(split, playlistId).map((clip) => clip.nodeId),
    ["a", "a", "b"],
  );

  // 'a' and 'b' already appear → nothing to append, same reference.
  assert.equal(addNodeFlowPlaylistClips(split, playlistId, ["a", "b"]), split);

  const added = addNodeFlowPlaylistClips(split, playlistId, ["c"]);
  assertValidDocument(added);
  assert.deepEqual(clipsOf(added, playlistId).at(-1), {
    nodeId: "c",
    trimStart: 0,
    trimEnd: 6,
  });
  // The split windows are untouched by appending.
  assert.deepEqual(clipsOf(added, playlistId).slice(0, 2), [
    { nodeId: "a", trimStart: 0, trimEnd: 4 },
    { nodeId: "a", trimStart: 4, trimEnd: 8 },
  ]);
});

test("replace swaps the source and resets the clip window", () => {
  const { document, playlistId } = createdPlaylist(["a", "b"]);
  const before = JSON.stringify(document);
  const next = replaceNodeFlowPlaylistClip(document, playlistId, 0, "c");
  assertValidDocument(next);
  assert.deepEqual(clipsOf(next, playlistId), [
    { nodeId: "c", trimStart: 0, trimEnd: 6 },
    { nodeId: "b", trimStart: 0, trimEnd: 5 },
  ]);
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
});

test("replace with the same source and window is a no-op, but resets a trimmed clip", () => {
  const { document, playlistId } = createdPlaylist(["a"]);
  assert.equal(replaceNodeFlowPlaylistClip(document, playlistId, 0, "a"), document);

  const trimmed = setNodeFlowPlaylistClipTrim(document, playlistId, 0, 1, 3);
  // Replacing the same source resets the window back to full length.
  const reset = replaceNodeFlowPlaylistClip(trimmed, playlistId, 0, "a");
  assertValidDocument(reset);
  assert.deepEqual(clipsOf(reset, playlistId), [{ nodeId: "a", trimStart: 0, trimEnd: 8 }]);
});

test("replace is a same-reference no-op for invalid indices, sources or playlists", () => {
  const { document, playlistId } = createdPlaylist(["a", "b"]);
  for (const [index, nodeId] of [
    [-1, "c"],
    [2, "c"],
    [1.5, "c"],
    [0, "missing"],
    [0, "no-media"],
    [0, "no-url"],
    [0, "img"],
  ] as const) {
    assert.equal(replaceNodeFlowPlaylistClip(document, playlistId, index, nodeId), document);
  }
  assert.equal(replaceNodeFlowPlaylistClip(document, "missing", 0, "c"), document);
  assert.equal(replaceNodeFlowPlaylistClip(document, playlistId, 0, "pl"), document);
});

test("original media lists unique valid sources in raw clip order", () => {
  const document = documentWith([
    videoNode("a", { mediaUrl: URL_A, duration: 8, title: "  Opening  " }),
    videoNode("b", { mediaUrl: URL_B, duration: 5 }),
    videoNode("c", { mediaUrl: null, duration: 4 }),
    imageNode("img"),
    playlistNode("pl", [
      { nodeId: "b", trimStart: 0, trimEnd: 2 },
      { nodeId: "missing", trimStart: 0, trimEnd: 1 },
      { nodeId: "a", trimStart: 1, trimEnd: 3 },
      { nodeId: "b", trimStart: 2, trimEnd: 5 },
      { nodeId: "c", trimStart: 0, trimEnd: 1 },
      { nodeId: "img", trimStart: 0, trimEnd: 1 },
      { nodeId: "a", trimStart: 3, trimEnd: 4 },
    ]),
  ]);

  assert.deepEqual(getNodeFlowPlaylistOriginalMedia(document, "pl"), [
    { nodeId: "b", title: "b", url: URL_B },
    { nodeId: "a", title: "Opening", url: URL_A },
  ]);
  assert.deepEqual(getNodeFlowPlaylistOriginalMedia(document, "missing"), []);
  assert.deepEqual(
    getNodeFlowPlaylistOriginalMedia(documentWith([playlistNode("empty", [])]), "empty"),
    [],
  );
});

test("original media lists a split source once", () => {
  const { document, playlistId } = createdPlaylist(["a"]);
  const split = splitNodeFlowPlaylistClip(document, playlistId, 0, 4);
  assert.deepEqual(getNodeFlowPlaylistOriginalMedia(split, playlistId), [
    { nodeId: "a", title: "a", url: URL_A },
  ]);
});

test("add and replace outputs are schema valid, immutable and no-op friendly", () => {
  const { document, playlistId } = createdPlaylist(["a"]);
  const before = JSON.stringify(document);
  const outputs = [
    addNodeFlowPlaylistClips(document, playlistId, ["b", "c"]),
    replaceNodeFlowPlaylistClip(document, playlistId, 0, "c"),
  ];
  for (const output of outputs) {
    assertValidDocument(output);
    assert.notEqual(output, document);
  }
  assert.equal(JSON.stringify(document), before, "the input document is not mutated");
});
