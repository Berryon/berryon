import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  DEFAULT_FILM_VOICE,
  type NodeFlowDocument,
  quoteTtsMicroUsd,
} from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";
import {
  filmShotVoice,
  filmVoiceBlocks,
  filmVoiceLabel,
  isFilmVoiceStale,
  quoteFilmVoice,
} from "./film-editor-voices";

function film(): NodeFlowDocument {
  let document = createNodeFlowDocument();
  for (const [index, id] of ["ready", "cut", "pending", "text", "silent"].entries())
    document.nodes.push(
      createNodeFlowNode(
        "video",
        { x: index * 400, y: 0 },
        { id, media: { id, url: `https://cdn.test/${id}.mp4`, duration: 4 } },
      ),
    );
  for (const [id, duration] of [
    ["ready-voice", 2],
    ["cut-voice", 5],
    ["pending-voice", 1],
  ] as const) {
    document.nodes.push(
      createNodeFlowNode(
        "audio",
        { x: 0, y: 400 },
        {
          id,
          title: id,
          prompt: "Old words",
          audio: { mode: "voice", model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
          media: { id, url: `https://cdn.test/${id}.mp3`, duration },
        },
      ),
    );
    const shot = id.replace("-voice", "");
    document = updateNodeFlowTimelineShot(document, shot, {
      voiceoverNodeId: id,
      narration: shot === "cut" ? "" : "Old words",
    });
  }
  document = updateNodeFlowTimelineShot(document, "text", { narration: "Only text" });
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "pending-voice" ? { ...node, media: null } : node,
    ),
  };
}

const label = (_key: string, options?: Record<string, unknown>) => String(options?.defaultValue);

test("voice blocks sit where the voice is heard, and mark what is cut off", () => {
  const plan = buildNodeFlowTimeline(film());
  const blocks = filmVoiceBlocks(plan, (shot) => shot.voiceoverSeconds);
  assert.deepEqual(
    blocks.map(({ nodeId, state, start, duration, cutSeconds }) => [
      nodeId,
      state,
      Number(start.toFixed(2)),
      Number(duration.toFixed(2)),
      Number(cutSeconds.toFixed(2)),
    ]),
    [
      ["ready", "ready", 0.2, 2, 0],
      ["cut", "ready", 4.2, 3.8, 1.2],
      ["pending", "pending", 8.2, 3.8, 0],
      ["text", "text", 12.2, 3.8, 0],
    ],
  );
  assert.equal(blocks[1]?.text, "cut-voice");
  const measured = filmVoiceBlocks(plan, () => 3);
  assert.equal(measured[0]?.duration, 3);
  assert.equal(measured[1]?.cutSeconds, 0);
});

test("a voice is stale only when its script differs from the text", () => {
  const same = film();
  const shot = (document: NodeFlowDocument) => buildNodeFlowTimeline(document).shots[0]!;
  assert.equal(isFilmVoiceStale(same, shot(same)), false);
  const edited = updateNodeFlowTimelineShot(same, "ready", { narration: "New words" });
  assert.equal(isFilmVoiceStale(edited, shot(edited)), true);
  const cleared = updateNodeFlowTimelineShot(same, "ready", { narration: "" });
  assert.equal(isFilmVoiceStale(cleared, shot(cleared)), false);
});

test("the price uses the shot's voice, or the voice the film already uses", () => {
  const document = film();
  const { shots } = buildNodeFlowTimeline(document);
  const price = (textLength: number) =>
    quoteTtsMicroUsd({ modelId: "minimax-speech-2.8", textLength }).microUsd;
  assert.equal(quoteFilmVoice(document, shots[0]!, true), price("Old words".length));
  assert.equal(quoteFilmVoice(document, shots[3]!, true), price("Only text".length));
  assert.equal(quoteFilmVoice(document, shots[0]!, false), 0);
  assert.equal(filmVoiceLabel(document, shots[0]!, label), "Calm Woman");
});

test("a film without any voice starts with the same default as the Agent", () => {
  assert.deepEqual(filmShotVoice(createNodeFlowDocument(), {}), DEFAULT_FILM_VOICE);
});
