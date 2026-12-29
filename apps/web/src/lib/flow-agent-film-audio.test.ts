import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
  resolveNodeFlowAudioRequest,
} from "@repo/shared";
import { z } from "zod";
import {
  applyFilmValues,
  describeFilmFailure,
  type FilmAudioItem,
  type FilmValues,
  filmAudioItems,
  filmAudioRequestKey,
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

test("a request key is a stable UUID that ignores the price and changes with the attempt", async () => {
  const { document, nodeIds } = place(base(), values);
  const node = document.nodes.find(({ id }) => id === nodeIds[4])!;
  const { input } = resolveNodeFlowAudioRequest(document, node);
  const key = await filmAudioRequestKey("p", node.id, input, 0);
  assert.ok(z.uuid().safeParse(key).success);
  assert.equal(await filmAudioRequestKey("p", node.id, { ...input, approvedMicroUsd: 1 }, 0), key);
  assert.notEqual(await filmAudioRequestKey("p", node.id, input, 1), key);
  assert.notEqual(await filmAudioRequestKey("q", node.id, input, 0), key);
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
        return;
      }
      voices += 1;
      most = Math.max(most, voices);
      await new Promise((resolve) => setTimeout(resolve, 8));
      voices -= 1;
      if (text === "Line c") throw failure(502, "TTS_FAILED");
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
