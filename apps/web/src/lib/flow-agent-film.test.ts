import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  getFlowAgentFilmRevision,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyFilmAudio,
  applyFlowFilmEdit,
  type FilmAudioRequest,
  quoteFilmAudio,
  snapshotFlowFilm,
} from "./flow-agent-film";
import { createNodeFlowNode } from "./node-flow";
import { withoutNodeFlowTimelineShots } from "./node-flow-timeline";

const clip = (id: string, x: number) =>
  createNodeFlowNode(
    "video",
    { x, y: 0 },
    {
      id,
      title: id,
      media: { id: `${id}-media`, url: `https://cdn.test/${id}.mp4`, duration: 5 },
    },
  );
const base = (): NodeFlowDocument => ({
  ...createNodeFlowDocument(),
  nodes: [clip("a", 0), clip("b", 600), clip("c", 1200)],
});
const titles = { voice: (shot: string) => `Voice ${shot}`, music: "Music" };
const request: FilmAudioRequest = {
  voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
  lines: [
    { nodeId: "a", text: "清晨六点，店里还很安静。" },
    { nodeId: "b", text: "这一杯，只为你做。" },
  ],
  music: { description: "Warm piano", durationSeconds: 15, instrumental: true },
};
function ok<T extends object>(value: T | { error: string }): T {
  assert.ok(!("error" in value), "error" in value ? String(value.error) : "");
  return value as T;
}
const edit = (document: NodeFlowDocument, change: Parameters<typeof applyFlowFilmEdit>[1]) =>
  applyFlowFilmEdit(document, change, getFlowAgentFilmRevision(document));

test("an edit sets order, trims and captions together", () => {
  const { document } = ok(
    edit(base(), {
      shots: [
        { nodeId: "c", trimEnd: 3 },
        { nodeId: "a", trimStart: 1, narration: "Hi" },
      ],
      captions: false,
    }),
  );
  nodeFlowDocumentSchema.parse(document);
  const film = snapshotFlowFilm(document);
  assert.deepEqual(
    film?.shots.map((shot) => [shot.nodeId, shot.trimStart, shot.trimEnd]),
    [
      ["c", 0, 3],
      ["a", 1, 5],
    ],
  );
  assert.equal(film?.captions, false);
});

test("a stale, impossible or empty edit changes nothing", () => {
  const document = base();
  assert.ok("error" in applyFlowFilmEdit(document, { captions: false }, "stale"));
  for (const change of [
    { shots: [{ nodeId: "a" }, { nodeId: "a" }] },
    { shots: [{ nodeId: "missing" }] },
    { shots: [{ nodeId: "a", trimStart: 6 }] },
    { shots: [{ nodeId: "a", trimStart: 3, trimEnd: 2 }] },
  ])
    assert.ok("error" in edit(document, change));
  const settled = ok(edit(document, { captions: false })).document;
  assert.ok("error" in edit(settled, { captions: false }));
});

test("audio is added as canvas nodes bound to the film", () => {
  const { document, nodeIds } = ok(applyFilmAudio(base(), request, titles));
  nodeFlowDocumentSchema.parse(document);
  assert.equal(nodeIds.length, 3);
  assert.deepEqual(
    document.timeline?.shots.map((shot) => shot.voiceoverNodeId),
    [nodeIds[0], nodeIds[1], undefined],
  );
  assert.equal(document.timeline?.audio?.musicNodeId, nodeIds[2]);
  assert.equal(snapshotFlowFilm(document)?.shots[0].voicePending, true);
  assert.deepEqual(snapshotFlowFilm(document)?.voice, request.voice);
});

test("a new take reuses the node and keeps the old sound until it is replaced", () => {
  const first = ok(applyFilmAudio(base(), request, titles));
  const recorded = {
    ...first.document,
    nodes: first.document.nodes.map((node) =>
      node.id === first.nodeIds[0]
        ? { ...node, media: { id: "take-1", url: "https://cdn.test/1.mp3", duration: 2 } }
        : node,
    ),
  };
  const next = ok(
    applyFilmAudio(
      recorded,
      { voice: request.voice, lines: [{ nodeId: "a", text: "早安" }] },
      titles,
    ),
  );
  assert.deepEqual(next.nodeIds, [first.nodeIds[0]]);
  assert.equal(
    next.document.nodes.find((node) => node.id === next.nodeIds[0])?.media?.id,
    "take-1",
  );
});

test("the quote is the sum of every line and the music", () => {
  const { voice, lines } = request;
  const total = quoteFilmAudio(base(), request, true);
  const parts = [
    ...lines.map((line) => quoteFilmAudio(base(), { voice, lines: [line] }, true)),
    quoteFilmAudio(base(), { lines: [], music: request.music }, true),
  ];
  assert.equal(
    total,
    parts.reduce<number>((sum, part) => sum + (part ?? Number.NaN), 0),
  );
  assert.equal(quoteFilmAudio(base(), request, false), 0);
});

test("deleting an audio node removes its binding", () => {
  const { document, nodeIds } = ok(applyFilmAudio(base(), request, titles));
  const nodes = document.nodes.filter((node) => !nodeIds.includes(node.id));
  const pruned = withoutNodeFlowTimelineShots({ ...document, nodes }, nodeIds);
  nodeFlowDocumentSchema.parse(pruned);
  assert.equal(pruned.timeline?.audio?.musicNodeId, undefined);
  assert.ok(pruned.timeline?.shots.every((shot) => !shot.voiceoverNodeId));
});

test("clips that share a voice get their own node, whichever lines are renewed", () => {
  const first = ok(applyFilmAudio(base(), request, titles));
  const shared = {
    ...first.document,
    timeline: {
      ...first.document.timeline!,
      shots: first.document.timeline!.shots.map((shot) => ({
        ...shot,
        voiceoverNodeId: first.nodeIds[0],
      })),
      audio: { ...first.document.timeline!.audio!, musicNodeId: first.nodeIds[0] },
    },
  };
  for (const ids of [["a"], ["a", "b"], ["c", "b", "a"]]) {
    const next = ok(
      applyFilmAudio(
        shared,
        { voice: request.voice, lines: ids.map((nodeId) => ({ nodeId, text: `New ${nodeId}` })) },
        titles,
      ),
    );
    nodeFlowDocumentSchema.parse(next.document);
    assert.equal(new Set(next.nodeIds).size, ids.length);
    const nodes = new Map(next.document.nodes.map((node) => [node.id, node]));
    for (const shot of next.document.timeline!.shots)
      assert.equal(
        nodes.get(shot.voiceoverNodeId!)?.draft.prompt,
        ids.includes(shot.nodeId) ? `New ${shot.nodeId}` : request.lines[0].text,
      );
    const music = nodes.get(next.document.timeline!.audio!.musicNodeId!);
    assert.equal(music?.draft.prompt, request.lines[0].text);
  }
});

test("a film edit fits changed shots only, preserving short user cuts on other voices", () => {
  const { document, nodeIds } = ok(applyFilmAudio(base(), request, titles));
  for (const id of nodeIds.slice(0, 2)) {
    document.nodes.find((node) => node.id === id)!.media = {
      id,
      url: "https://cdn.test/voice.mp3",
      duration: 3,
    };
  }
  for (const shot of document.timeline!.shots) shot.trimEnd = 1;
  const captions = ok(edit(document, { captions: false })).document;
  assert.deepEqual(
    captions.timeline?.shots.map((s) => s.trimEnd),
    [1, 1, 1],
  );
  const next = ok(
    edit(captions, {
      shots: [
        { nodeId: "a", trimEnd: 1.5 },
        { nodeId: "b", trimEnd: 1 },
      ],
    }),
  ).document;
  assert.deepEqual(
    next.timeline?.shots.map((s) => s.trimEnd),
    [3.35, 1],
  );
});
