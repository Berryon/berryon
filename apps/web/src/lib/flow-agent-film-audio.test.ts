import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import {
  applyFilmValues,
  describeFilmFailure,
  type FilmAudioItem,
  type FilmValues,
  filmAudioItems,
  filmItemValues,
  filmMediaMarks,
  matchesFilmApproval,
  matchesFilmItem,
  revertFilmAudio,
  runFilmAudio,
  sumFilmAudio,
} from "./flow-agent-film-audio";
import { createNodeFlowNode } from "./node-flow";

const clip = (id: string, x: number) =>
  createNodeFlowNode(
    "video",
    { x, y: 0 },
    { id, title: id, media: { id: `${id}-m`, url: `https://cdn.test/${id}.mp4`, duration: 5 } },
  );
const base = (): NodeFlowDocument => ({
  ...createNodeFlowDocument(),
  nodes: ["a", "b", "c", "d"].map((id, index) => clip(id, index * 600)),
});
const titles = { voice: (shot: string) => `Voice ${shot}`, music: "Music" };
const values: FilmValues = {
  voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
  lines: ["a", "b", "c", "d"].map((nodeId) => ({ nodeId, text: `Line ${nodeId}` })),
  music: { description: "Warm piano", durationSeconds: 15, instrumental: true },
  captions: false,
};
function place(document: NodeFlowDocument, next: FilmValues) {
  const applied = applyFilmValues(document, next, titles);
  assert.ok("document" in applied);
  return applied;
}
const failure = (status: number | undefined, code?: string) =>
  Object.assign(new Error("x"), { status, code });

test("captions follow the switch only when there is a voiceover", () => {
  assert.equal(place(base(), values).document.timeline?.captions, false);
  const music = place(base(), { lines: [], music: values.music, captions: false });
  assert.equal(music.document.timeline?.captions, undefined);
});

test("items name the clip and add up to the price", () => {
  const { document, nodeIds } = place(base(), values);
  const items = filmAudioItems(document, nodeIds, true);
  assert.deepEqual(
    items.map(({ kind, title }) => [kind, title]),
    [
      ["voice", "a"],
      ["voice", "b"],
      ["voice", "c"],
      ["voice", "d"],
      ["music", "Music"],
    ],
  );
  assert.equal(sumFilmAudio(items), 4 * 1_200 + 75_000);
  assert.equal(sumFilmAudio(filmAudioItems(document, nodeIds, false)), null);
});

test("approved items stop matching when the text, the voice, the clip or the price changes", () => {
  const { document, nodeIds } = place(base(), values);
  const [item] = filmAudioItems(document, nodeIds, true);
  const change = (update: (value: NodeFlowDocument) => NodeFlowDocument) =>
    update(structuredClone(document));
  const node = (value: NodeFlowDocument) => value.nodes.find(({ id }) => id === item.nodeId)!;
  assert.equal(matchesFilmApproval(document, item, true), true);
  assert.equal(matchesFilmApproval(document, { ...item, microUsd: 1 }, true), false);
  const changed = [
    change((value) => {
      node(value).draft.prompt = "Other";
      return value;
    }),
    change((value) => {
      Object.assign(node(value).draft.audio!, { voiceId: "Wise_Woman" });
      return value;
    }),
    change((value) => {
      const [first, second] = value.timeline!.shots;
      [first.voiceoverNodeId, second.voiceoverNodeId] = [
        second.voiceoverNodeId,
        first.voiceoverNodeId,
      ];
      return value;
    }),
    change((value) => ({ ...value, nodes: value.nodes.filter(({ id }) => id !== item.nodeId) })),
  ];
  for (const value of changed) assert.equal(matchesFilmItem(value, item), false);
  const restored = filmItemValues(filmAudioItems(document, nodeIds, true), false);
  assert.deepEqual(restored, values);
});

test("a media mark tells a later take from the one that failed", () => {
  const saved = new Map<string, string>();
  const windowed = globalThis as { window?: unknown };
  const before = windowed.window;
  windowed.window = {
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    },
  };
  try {
    const marks = filmMediaMarks("owner", "project");
    const { document, nodeIds } = place(base(), values);
    const media = (id: string) => ({
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === nodeIds[0] ? { ...node, media: { id, url: `https://cdn.test/${id}` } } : node,
      ),
    });
    assert.equal(marks.renewed(media("old"), nodeIds[0]), false);
    marks.save(media("old"), nodeIds);
    assert.equal(marks.renewed(media("old"), nodeIds[0]), false);
    assert.equal(marks.renewed(media("new"), nodeIds[0]), true);
    assert.equal(filmMediaMarks("other", "project").renewed(media("new"), nodeIds[0]), false);
  } finally {
    windowed.window = before;
  }
});

test("voices run three at a time beside the music, and one failure leaves the rest alone", async () => {
  const { document, nodeIds } = place(base(), values);
  let voices = 0;
  let most = 0;
  let musicBesideVoice = false;
  const outcome = await runFilmAudio(filmAudioItems(document, nodeIds, true), {
    signal: new AbortController().signal,
    onChange: () => {},
    generate: async ({ kind, text }) => {
      if (kind === "music") {
        await new Promise((resolve) => setTimeout(resolve, 2));
        musicBesideVoice = voices > 0;
        return undefined;
      }
      voices += 1;
      most = Math.max(most, voices);
      await new Promise((resolve) => setTimeout(resolve, 8));
      voices -= 1;
      if (text === "Line c") throw failure(502, "TTS_FAILED");
      return undefined;
    },
  });
  assert.equal(most, 3);
  assert.equal(musicBesideVoice, true);
  assert.deepEqual(
    outcome.map(({ state }) => state),
    ["done", "done", "failed", "done", "done"],
  );
  assert.equal(outcome[2].uncharged, true);
});

test("an empty balance stops further requests and Stop marks the rest as stopped", async () => {
  const { document, nodeIds } = place(base(), { ...values, music: undefined });
  const items = filmAudioItems(document, nodeIds, true);
  const asked: string[] = [];
  const broke = await runFilmAudio(items, {
    signal: new AbortController().signal,
    onChange: () => {},
    generate: async ({ text }) => {
      asked.push(text);
      throw failure(402, "INSUFFICIENT_BALANCE");
    },
  });
  assert.equal(asked.length, 3);
  assert.ok(broke.every(({ state, code }) => state === "failed" && code));
  const controller = new AbortController();
  const stopped = await runFilmAudio(items, {
    signal: controller.signal,
    onChange: () => {},
    generate: async () => {
      controller.abort();
      controller.signal.throwIfAborted();
      return undefined;
    },
  });
  assert.deepEqual(new Set(stopped.map(({ state }: FilmAudioItem) => state)), new Set(["stopped"]));
});

test("only an answered failure is called free", () => {
  assert.equal(describeFilmFailure(failure(402, "INSUFFICIENT_BALANCE")).uncharged, true);
  assert.equal(describeFilmFailure(failure(undefined)).uncharged, false);
  assert.equal(describeFilmFailure(failure(503)).uncharged, false);
  assert.equal(describeFilmFailure(failure(500, "AUDIO_SUBMIT_UNKNOWN")).uncharged, false);
});

test("a rejected start removes new nodes, restores old takes and keeps later edits", () => {
  const first = place(base(), { ...values, lines: values.lines.slice(0, 1) });
  const recorded = {
    ...first.document,
    nodes: first.document.nodes.map((node) =>
      node.id === first.nodeIds[0]
        ? { ...node, media: { id: "take", url: "https://cdn.test/1.mp3", duration: 2 } }
        : node,
    ),
  };
  const second = place(recorded, {
    ...values,
    captions: true,
    lines: [
      { nodeId: "a", text: "New" },
      { nodeId: "b", text: "Other" },
    ],
    music: undefined,
  });
  const edited = {
    ...second.document,
    nodes: second.document.nodes.map((node) =>
      node.id === "c" ? { ...node, title: "Renamed" } : node,
    ),
  };
  const reverted = revertFilmAudio(edited, recorded, second.nodeIds);
  nodeFlowDocumentSchema.parse(reverted);
  assert.deepEqual(reverted.timeline, recorded.timeline);
  assert.equal(reverted.nodes.length, recorded.nodes.length);
  assert.equal(reverted.nodes.find(({ id }) => id === "c")?.title, "Renamed");
  const voice = reverted.nodes.find(({ id }) => id === first.nodeIds[0]);
  assert.deepEqual([voice?.draft.prompt, voice?.media?.id], ["Line a", "take"]);
});
