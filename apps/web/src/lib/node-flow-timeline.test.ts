import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { removeNodeFlowSelection } from "./node-flow-editor-actions";
import {
  addNodeFlowTimelineShot,
  buildNodeFlowTimeline,
  getNodeFlowTimelineCandidateShots,
  getNodeFlowTimelineVoiceoverUrls,
  getNodeFlowVoiceoverCandidates,
  removeNodeFlowTimelineShot,
  updateNodeFlowTimelineShot,
} from "./node-flow-timeline";

const VIDEO = {
  model: "veo-3.1-fast-generate-preview",
  mode: "text",
  duration: 5,
  aspectRatio: "16:9",
} as const;

function video(id: string, y: number, withMedia = true) {
  return createNodeFlowNode(
    "video",
    { x: 0, y },
    {
      id,
      title: `Shot ${id}`,
      video: VIDEO,
      ...(withMedia && { media: { id: `m-${id}`, url: `https://cdn.test/${id}.mp4` } }),
    },
  );
}

function audio(id: string, y: number, url: string | null = `https://cdn.test/${id}.mp3`) {
  return createNodeFlowNode(
    "audio",
    { x: 400, y },
    { id, title: `Line ${id}`, ...(url && { media: { id: `m-${id}`, url } }) },
  );
}

function documentWith(...nodes: ReturnType<typeof video>[]): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(...nodes);
  return document;
}

test("an uploaded clip is complete on the timeline without a generation run", () => {
  const document = documentWith(video("ready", 0), video("empty", 200, false));
  assert.deepEqual(
    buildNodeFlowTimeline(document).shots.map((shot) => shot.status),
    ["succeeded", "idle"],
  );
  assert.deepEqual(document.runs, []);
});

test("a document without a timeline is seeded from every video node in reading order", () => {
  const document = documentWith(video("b", 200), video("a", 0));
  assert.deepEqual(
    buildNodeFlowTimeline(document).shots.map((shot) => shot.nodeId),
    ["a", "b"],
  );
});

test("video nodes added after the timeline was persisted are not appended implicitly", () => {
  const seeded = addNodeFlowTimelineShot(documentWith(video("a", 0), video("b", 100)), "a");
  // Seeded plan already covers a+b; persist it by editing, then add a third node to the canvas.
  const persisted = updateNodeFlowTimelineShot(seeded, "a", { narration: "hello" });
  assert.ok(persisted.timeline);
  const withExtra: NodeFlowDocument = {
    ...persisted,
    nodes: [...persisted.nodes, video("final-film", 300)],
  };
  assert.deepEqual(
    buildNodeFlowTimeline(withExtra).shots.map((shot) => shot.nodeId),
    ["a", "b"],
  );
  assert.deepEqual(
    getNodeFlowTimelineCandidateShots(withExtra).map((candidate) => candidate.nodeId),
    ["final-film"],
  );
});

test("addNodeFlowTimelineShot appends an explicit shot and keeps the document schema-valid", () => {
  const base = documentWith(video("a", 0), video("b", 100));
  const persisted = updateNodeFlowTimelineShot(base, "a", { narration: "x" });
  const extra: NodeFlowDocument = { ...persisted, nodes: [...persisted.nodes, video("c", 200)] };
  const added = addNodeFlowTimelineShot(extra, "c");
  assert.deepEqual(
    buildNodeFlowTimeline(added).shots.map((shot) => shot.nodeId),
    ["a", "b", "c"],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(added).success, true);
  // Idempotent and ignores unknown / non-video nodes.
  assert.equal(addNodeFlowTimelineShot(added, "c"), added);
  assert.equal(addNodeFlowTimelineShot(added, "missing"), added);
});

test("removeNodeFlowTimelineShot drops a shot but never the last one", () => {
  const base = updateNodeFlowTimelineShot(documentWith(video("a", 0), video("b", 100)), "a", {
    narration: "x",
  });
  const removed = removeNodeFlowTimelineShot(base, "b");
  assert.deepEqual(
    buildNodeFlowTimeline(removed).shots.map((shot) => shot.nodeId),
    ["a"],
  );
  assert.equal(removeNodeFlowTimelineShot(removed, "a"), removed);
});

test("deleting a video node still removes its shot and keeps other shots", () => {
  const base = updateNodeFlowTimelineShot(documentWith(video("a", 0), video("b", 100)), "a", {
    narration: "x",
  });
  const next = removeNodeFlowSelection(base, ["a"], []);
  assert.deepEqual(
    buildNodeFlowTimeline(next).shots.map((shot) => shot.nodeId),
    ["b"],
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
});

test("voiceover candidates list only audio nodes that have media", () => {
  const document = documentWith(video("a", 0), audio("n1", 0), audio("n2", 50, null));
  assert.deepEqual(getNodeFlowVoiceoverCandidates(document), [{ nodeId: "n1", title: "Line n1" }]);
});

test("binding a voiceover to an audio node resolves its media and persists only the reference", () => {
  const document = documentWith(video("a", 0), audio("n1", 0));
  const bound = updateNodeFlowTimelineShot(document, "a", { voiceoverNodeId: "n1" });
  const persisted = bound.timeline?.shots[0];
  assert.equal(persisted?.voiceoverNodeId, "n1");
  assert.equal(persisted?.voiceoverUrl, undefined);
  assert.equal(nodeFlowDocumentSchema.safeParse(bound).success, true);
  const shot = buildNodeFlowTimeline(bound).shots[0];
  assert.equal(shot?.voiceoverUrl, "https://cdn.test/n1.mp3");
  assert.equal(shot?.voiceoverName, "Line n1");
  assert.equal(
    getNodeFlowTimelineVoiceoverUrls(buildNodeFlowTimeline(bound))[0]?.url,
    "https://cdn.test/n1.mp3",
  );

  // Regenerated narration (new media on the same node) flows through without re-picking.
  const regenerated: NodeFlowDocument = {
    ...bound,
    nodes: bound.nodes.map((node) =>
      node.id === "n1" ? { ...node, media: { id: "m2", url: "https://cdn.test/n1-v2.mp3" } } : node,
    ),
  };
  assert.equal(
    buildNodeFlowTimeline(regenerated).shots[0]?.voiceoverUrl,
    "https://cdn.test/n1-v2.mp3",
  );
});

test("a bound voiceover keeps the audio node title while its media is cleared or regenerating", () => {
  const document = documentWith(video("a", 0), audio("n1", 0));
  const bound = updateNodeFlowTimelineShot(document, "a", { voiceoverNodeId: "n1" });
  const cleared: NodeFlowDocument = {
    ...bound,
    nodes: bound.nodes.map((node) => {
      if (node.id !== "n1") return node;
      const { media: _media, ...rest } = node;
      return rest as typeof node;
    }),
  };
  const shot = buildNodeFlowTimeline(cleared).shots[0];
  assert.equal(shot?.voiceoverUrl, null);
  assert.equal(shot?.voiceoverNodeId, "n1");
  assert.equal(shot?.voiceoverName, "Line n1");
  // A vanished node still resolves to no name.
  const removed: NodeFlowDocument = { ...bound, nodes: bound.nodes.filter((n) => n.id !== "n1") };
  assert.equal(buildNodeFlowTimeline(removed).shots[0]?.voiceoverName, null);
});

test("binding rejects non-audio or media-less nodes and URL patches unbind", () => {
  const document = documentWith(
    video("a", 0),
    video("b", 10),
    audio("empty", 0, null),
    audio("n1", 5),
  );
  for (const rejected of ["b", "empty"]) {
    const next = updateNodeFlowTimelineShot(document, "a", { voiceoverNodeId: rejected });
    assert.equal(buildNodeFlowTimeline(next).shots[0]?.voiceoverNodeId, null);
  }
  const bound = updateNodeFlowTimelineShot(document, "a", { voiceoverNodeId: "n1" });
  const uploaded = updateNodeFlowTimelineShot(bound, "a", {
    voiceoverUrl: "https://cdn.test/own.mp3",
    voiceoverName: "own.mp3",
  });
  const shot = uploaded.timeline?.shots.find((entry) => entry.nodeId === "a");
  assert.equal(shot?.voiceoverNodeId, undefined);
  assert.equal(shot?.voiceoverUrl, "https://cdn.test/own.mp3");
  const cleared = updateNodeFlowTimelineShot(bound, "a", {
    voiceoverUrl: null,
    voiceoverName: null,
  });
  assert.equal(buildNodeFlowTimeline(cleared).shots[0]?.voiceoverUrl, null);
  assert.equal(cleared.timeline?.shots[0]?.voiceoverNodeId, undefined);
});

test("deleting the bound audio node drops the binding and stays schema-valid", () => {
  const bound = updateNodeFlowTimelineShot(documentWith(video("a", 0), audio("n1", 0)), "a", {
    voiceoverNodeId: "n1",
  });
  const next = removeNodeFlowSelection(bound, ["n1"], []);
  assert.equal(next.timeline?.shots[0]?.voiceoverNodeId, undefined);
  assert.equal(buildNodeFlowTimeline(next).shots[0]?.voiceoverUrl, null);
  assert.equal(nodeFlowDocumentSchema.safeParse(next).success, true);
});
