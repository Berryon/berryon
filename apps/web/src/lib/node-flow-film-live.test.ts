import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { applyFlowFilmEdit, snapshotFlowFilm } from "./flow-agent-film";
import { createNodeFlowNode } from "./node-flow";
import {
  filmSpeechUrls,
  planFilmLive,
  setFilmComments,
  setFilmLine,
  setFilmLive,
} from "./node-flow-film-live";
import {
  buildNodeFlowTimeline,
  moveNodeFlowTimelineShot,
  setNodeFlowTimelineCaptions,
  updateNodeFlowTimelineShot,
} from "./node-flow-timeline";

const media = (id: string, url: string) => ({ id, url, duration: 10 });
const runIds = {
  one: "6f9619ff-8b86-4d01-b42d-00cf4fc964f1",
  two: "6f9619ff-8b86-4d01-b42d-00cf4fc964f2",
};
const clip = (id: keyof typeof runIds, x: number, prompt: string) => ({
  ...createNodeFlowNode(
    "video",
    { x, y: 0 },
    { id, title: id, prompt, media: media(runIds[id], `https://cdn.test/${id}.mp4`) },
  ),
  origin: { runId: runIds[id], mediaId: runIds[id] },
});
const finished = (id: keyof typeof runIds, prompt: string) =>
  ({
    id: runIds[id],
    nodeId: id,
    taskId: null,
    error: null,
    status: "succeeded",
    results: [{ mediaId: runIds[id], mediaType: "video", url: `https://cdn.test/${id}.mp4` }],
    promptParts: [{ type: "text", text: prompt }],
    inputs: [],
    request: {
      kind: "video",
      input: {
        projectId: "6f9619ff-8b86-4d01-b42d-00cf4fc964ff",
        model: "muse-video-2",
        duration: 10,
        aspectRatio: "9:16",
      },
    },
  }) as unknown as NodeFlowDocument["runs"][number];
const FIRST = '0-4s: he asks: "Did nobody call me?"\n4-10s: silent.';
const SECOND = '0-10s: he says: "Thank you."';

function film(): NodeFlowDocument {
  const document: NodeFlowDocument = {
    ...createNodeFlowDocument(),
    nodes: [
      createNodeFlowNode(
        "image",
        { x: 0, y: 0 },
        { id: "face", title: "face", media: media("face", "https://cdn.test/face.jpg") },
      ),
      clip("one", 600, FIRST),
      clip("two", 1200, SECOND),
    ],
    edges: [{ id: "e", source: "face", target: "one" }],
    runs: [finished("one", FIRST), finished("two", SECOND)],
  };
  const live = setFilmLive(document, { host: "Friar Sand", viewers: "72K" });
  const first = setFilmComments(live, "one", [
    { kind: "float", at: 6, text: "again the curtain" },
    { kind: "chat", at: 1, name: "Pig", text: "I did call" },
    { kind: "float", at: 6.5, text: "poor man" },
  ]);
  return setFilmComments(first, "two", [{ kind: "gift", at: 2, name: "Pig", text: "hearts" }]);
}

const track = (document: NodeFlowDocument) =>
  planFilmLive(buildNodeFlowTimeline(document), new Map());

test("a livestream film stays valid and keeps its comments in time order", () => {
  const document = nodeFlowDocumentSchema.parse(film());
  assert.deepEqual(
    document.timeline?.shots[0]?.comments?.map((comment) => comment.at),
    [1, 6, 6.5],
  );
  assert.deepEqual(document.timeline?.live, {
    enabled: true,
    host: "Friar Sand",
    viewers: "72K",
  });
  assert.equal(track(document)?.avatarUrl, "https://cdn.test/face.jpg");
  assert.equal(filmSpeechUrls(buildNodeFlowTimeline(document)).length, 2);
});

test("comments and captions sit on the film's own clock", () => {
  const plan = track(film());
  assert.deepEqual(
    plan?.items.map(({ kind, lane }) => [kind, lane]),
    [
      ["chat", 0],
      ["float", 0],
      ["float", 1],
      ["gift", 0],
    ],
  );
  assert.ok(plan!.items[3]!.time >= 10);
  assert.deepEqual(
    plan?.captions.map(({ text }) => text),
    ["Did nobody call me?", "Thank you"],
  );
});

test("cutting or moving a clip takes its comments along", () => {
  const cut = updateNodeFlowTimelineShot(film(), "one", { trimStart: 5 });
  assert.deepEqual(
    track(cut)?.items.map(({ text }) => text),
    ["again the curtain", "poor man", "hearts"],
  );
  assert.equal(cut.timeline?.shots[0]?.comments?.length, 3);
  const moved = moveNodeFlowTimelineShot(film(), "two", -1);
  assert.equal(track(moved)?.items[0]?.text, "hearts");
});

test("captions and comments can be switched off without losing them", () => {
  const silent = track(setNodeFlowTimelineCaptions(film(), false));
  assert.deepEqual(silent?.captions, []);
  assert.equal(silent?.items.length, 4);
  const off = setFilmLive(film(), { enabled: false });
  assert.equal(track(off), null);
  assert.deepEqual(filmSpeechUrls(buildNodeFlowTimeline(off)), []);
  assert.equal(track(setFilmLive(off, { enabled: true }))?.items.length, 4);
});

test("a new line edits only the clip that speaks it", () => {
  const document = film();
  const next = setFilmLine(document, "one", 0, "Is there no cake?");
  assert.match(next.nodes[1]!.draft.prompt, /he asks: "Is there no cake\?"\n4-10s: silent\./);
  assert.equal(next.nodes[2], document.nodes[2]);
  assert.equal(setFilmLine(document, "one", 0, " "), document);
});

test("a reference inside the old words goes, the ones around them stay", () => {
  const document = film();
  const node = document.nodes[1]!;
  node.draft.promptParts = [
    { type: "text", text: "Same man as " },
    { type: "reference", nodeId: "face" },
    { type: "text", text: '\n0-4s: he asks: "Hi ' },
    { type: "reference", nodeId: "face" },
    { type: "text", text: '"' },
  ] as typeof node.draft.promptParts;
  node.draft.prompt = 'Same man as X\n0-4s: he asks: "Hi X"';
  assert.deepEqual(setFilmLine(document, "one", 0, "New").nodes[1]!.draft.promptParts, [
    { type: "text", text: "Same man as " },
    { type: "reference", nodeId: "face" },
    { type: "text", text: '\n0-4s: he asks: "New"' },
  ]);
});

test("a comment inside the cut stays visible when its line comes early", () => {
  const cut = updateNodeFlowTimelineShot(film(), "two", { trimStart: 1.9 });
  const values = new Float32Array(400);
  values.fill(1, 4, 40);
  const peaks = new Map([["https://cdn.test/two.mp4", { seconds: 10, values }]]);
  const items = planFilmLive(buildNodeFlowTimeline(cut), peaks)!.items;
  const gift = items.find((item) => item.kind === "gift");
  assert.ok(gift && gift.time >= 10 && gift.time < 18.1);
});

test("an Agent edit never drops a clip that is still being made", () => {
  const document = film();
  const pending = createNodeFlowNode(
    "video",
    { x: 900, y: 0 },
    { id: "pending", title: "pending" },
  );
  const [one, two] = document.timeline!.shots;
  const withPending = {
    ...document,
    nodes: [...document.nodes, pending],
    timeline: { ...document.timeline!, shots: [one!, { nodeId: "pending" }, two!] },
  };
  const edit = { shots: [{ nodeId: "one", comments: [] }, { nodeId: "two" }] };
  const { revision } = snapshotFlowFilm(withPending)!;
  const result = applyFlowFilmEdit(withPending, edit, revision);
  assert.ok("document" in result);
  assert.deepEqual(
    result.document.timeline?.shots.map((shot) => shot.nodeId),
    ["one", "pending", "two"],
  );
});

test("a line keeps the references mentioned in the prompt", () => {
  const document = film();
  const node = document.nodes[1]!;
  node.draft.promptParts = [
    { type: "text", text: "Same man as " },
    { type: "reference", nodeId: "face" },
    { type: "text", text: '\n0-4s: he asks: "Did nobody call me?"' },
  ] as typeof node.draft.promptParts;
  node.draft.prompt = 'Same man as X\n0-4s: he asks: "Did nobody call me?"';
  const parts = setFilmLine(document, "one", 0, "Why?").nodes[1]!.draft.promptParts;
  assert.equal(parts?.[1]?.type, "reference");
  assert.deepEqual(parts?.[2], { type: "text", text: '\n0-4s: he asks: "Why?"' });
});

test("the Agent reads the comments and can rewrite them", () => {
  const document = film();
  const snapshot = snapshotFlowFilm(document)!;
  assert.equal(snapshot.shots[0]?.comments?.length, 3);
  assert.equal(snapshot.live?.host, "Friar Sand");
  const result = applyFlowFilmEdit(
    document,
    {
      live: { host: "Printer" },
      shots: [
        { nodeId: "one", comments: [{ kind: "chat", at: 1, name: "Paper", text: "let me out" }] },
        { nodeId: "two" },
      ],
    },
    snapshot.revision,
  );
  assert.ok("document" in result);
  const { timeline } = nodeFlowDocumentSchema.parse(result.document);
  assert.equal(timeline?.live?.host, "Printer");
  assert.equal(timeline?.live?.viewers, "72K");
  assert.equal(timeline?.shots[0]?.comments?.[0]?.text, "let me out");
  assert.equal(timeline?.shots[1]?.comments?.length, 1);
});

test("a translation follows each spoken phrase and is dropped with the old words", () => {
  const document = film();
  const [one, two] = document.timeline!.shots;
  one!.translations = ["¿Nadie me llamó?"];
  two!.translations = ["Gracias"];
  const parsed = nodeFlowDocumentSchema.parse(document);
  const shown = (value: NodeFlowDocument) =>
    track(value)?.captions.map(({ text, translation }) => [text, translation]);
  assert.deepEqual(shown(parsed), [
    ["Did nobody call me?", "¿Nadie me llamó?"],
    ["Thank you", "Gracias"],
  ]);
  const moved = moveNodeFlowTimelineShot(parsed, "two", -1);
  assert.deepEqual(shown(moved)?.[0], ["Thank you", "Gracias"]);
  const edited = nodeFlowDocumentSchema.parse(setFilmLine(parsed, "one", 0, "Is there no cake?"));
  assert.equal(edited.timeline?.shots[0]?.translations, undefined);
  assert.deepEqual(edited.timeline?.shots[1]?.translations, ["Gracias"]);
});
