import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { applyFilmAudio, applyFlowFilmEdit, snapshotFlowFilm } from "./flow-agent-film";
import {
  estimateFilmSeconds,
  estimateSpeechSeconds,
  filmChanges,
  filmSuggestions,
  formatFilmCost,
  isFilmRun,
  summarizeFilm,
} from "./flow-agent-film-summary";
import { createNodeFlowNode } from "./node-flow";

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
  nodes: [clip("a", 0), clip("b", 600)],
});
const film = (document: NodeFlowDocument) => snapshotFlowFilm(document)!;
function edited(document: NodeFlowDocument, change: Parameters<typeof applyFlowFilmEdit>[1]) {
  const next = applyFlowFilmEdit(document, change, film(document).revision);
  assert.ok("document" in next);
  return next.document;
}
function voiced(seconds: number) {
  const audio = applyFilmAudio(
    base(),
    {
      voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
      lines: [{ nodeId: "a", text: "早安" }],
      music: { description: "Warm piano", durationSeconds: 15, instrumental: true },
    },
    { voice: (title) => title, music: "Music" },
  );
  assert.ok("document" in audio);
  const [voice, music] = audio.nodeIds;
  return {
    ...audio.document,
    nodes: audio.document.nodes.map((node) =>
      node.id === voice || node.id === music
        ? { ...node, media: { id: node.id, url: "https://cdn.test/a.mp3", duration: seconds } }
        : node,
    ),
  };
}

test("small audio prices show what they really cost and never less", () => {
  assert.equal(formatFilmCost(80_400), "$0.0804");
  assert.equal(formatFilmCost(75_000), "$0.075");
  assert.equal(formatFilmCost(1_200), "$0.0012");
  assert.equal(formatFilmCost(1_210), "$0.0013");
  assert.equal(formatFilmCost(100_000), "$0.10");
  assert.equal(formatFilmCost(2_000_000), "$2.00");
});

test("speaking time follows the text and the speed", () => {
  assert.equal(estimateSpeechSeconds(""), 0);
  assert.equal(estimateSpeechSeconds("清晨六点，店里还很安静。").toFixed(1), "2.6");
  const english = estimateSpeechSeconds("Good morning, come in and sit down.");
  assert.ok(english > 2 && english < 4);
  assert.ok(estimateSpeechSeconds("清晨六点，店里还很安静。", 1.5) < 2);
  const trimmed = edited(base(), { shots: [{ nodeId: "a", trimEnd: 1 }, { nodeId: "b" }] });
  assert.equal(estimateFilmSeconds(trimmed, []), 6);
  const longer = estimateFilmSeconds(trimmed, [{ nodeId: "a", text: "清晨六点，店里还很安静。" }]);
  assert.ok(longer > 7.9 && longer < 8.1);
});

test("the summary counts what is really in the film", () => {
  const summary = summarizeFilm(voiced(2));
  assert.deepEqual(
    [summary.clips, summary.lines, summary.voiceId, summary.music, summary.captions],
    [2, 1, "Calm_Woman", "Warm piano", true],
  );
  assert.deepEqual(summary.overrun, []);
  assert.deepEqual(summarizeFilm(voiced(6)).overrun, [
    { nodeId: "a", title: "a", wholeClip: true },
  ]);
  const short = edited(voiced(2), { shots: [{ nodeId: "a", trimEnd: 5 }, { nodeId: "b" }] });
  const cut = {
    ...short,
    timeline: {
      ...short.timeline!,
      shots: [{ nodeId: "a", trimEnd: 1 }].map((shot) => ({
        ...short.timeline!.shots[0],
        ...shot,
      })),
    },
  };
  assert.deepEqual(
    summarizeFilm(cut).overrun.map(({ wholeClip }) => wholeClip),
    [false],
  );
  assert.deepEqual(filmSuggestions(summary), ["faster", "male", "captionsOff"]);
  assert.deepEqual(filmSuggestions({ ...summary, voiceId: "Elegant_Man", captions: false }), [
    "faster",
    "female",
    "captionsOn",
  ]);
  assert.deepEqual(filmSuggestions(summarizeFilm(base())), ["faster", "voice", "music"]);
});

test("each free edit is described once", () => {
  const before = base();
  const kinds = (document: NodeFlowDocument) =>
    filmChanges(film(before), film(document)).map(({ kind, nodeId }) => [kind, nodeId]);
  assert.deepEqual(kinds(before), []);
  const shorter = edited(before, { shots: [{ nodeId: "a", trimEnd: 3 }, { nodeId: "b" }] });
  assert.deepEqual(filmChanges(film(before), film(shorter)), [
    { kind: "trim", nodeId: "a", from: 5, to: 3 },
  ]);
  assert.deepEqual(kinds(edited(before, { shots: [{ nodeId: "b" }, { nodeId: "a" }] })), [
    ["order", undefined],
  ]);
  assert.deepEqual(
    kinds(
      edited(before, {
        shots: [{ nodeId: "b", narration: "Hi" }],
        captions: false,
        musicVolume: 0.2,
      }),
    ),
    [
      ["removed", "a"],
      ["narration", "b"],
      ["captionsOff", undefined],
      ["musicVolume", undefined],
    ],
  );
  const moved = edited(shorter, { shots: [{ nodeId: "a", trimStart: 1, trimEnd: 4 }] });
  assert.deepEqual(filmChanges(film(shorter), film(moved))[1], {
    kind: "trim",
    nodeId: "a",
    from: { start: 0, end: 3 },
    to: { start: 1, end: 4 },
  });
});

test("a run is a film run when it makes audio", () => {
  const document = voiced(2);
  const run = (nodeId: string, receipt: unknown = null) =>
    ({ steps: [{ nodeId, receipt }] }) as Parameters<typeof isFilmRun>[0];
  const voice = document.nodes.find((node) => node.type === "audio")!.id;
  assert.equal(isFilmRun(run(voice), document), true);
  assert.equal(isFilmRun(run("a"), document), false);
  assert.equal(isFilmRun(run("gone", { kind: "audio", nodeId: "gone" }), document), true);
});
