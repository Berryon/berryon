import { assert, test } from "vitest";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "../schemas/node-flow";
import { fitFilmToVoices } from "./node-flow-film";

function film(voiceSeconds: number | undefined, trimStart: number, trimEnd: number) {
  const node = (id: string, type: "video" | "audio", duration?: number) => ({
    id,
    type,
    position: { x: 0, y: 0 },
    title: id,
    media: duration ? { id: `${id}-media`, url: `https://cdn.test/${id}`, duration } : null,
    draft: { prompt: "", count: 1 as const },
    origin: null,
  });
  const document: NodeFlowDocument = {
    ...createNodeFlowDocument(),
    nodes: [node("clip", "video", 5), node("voice", "audio", voiceSeconds)],
    timeline: {
      shots: [{ nodeId: "clip", trimStart, trimEnd, voiceoverNodeId: "voice" }],
      transition: "cut",
    },
  };
  return nodeFlowDocumentSchema.parse(document);
}
const window = (document: NodeFlowDocument) => {
  const { trimStart = 0, trimEnd = 0 } = fitFilmToVoices(document).timeline?.shots[0] ?? {};
  return [Number(trimStart.toFixed(2)), Number(trimEnd.toFixed(2))];
};

test("a shot grows only until its voice fits", () => {
  assert.deepEqual(window(film(2, 1, 2)), [1, 3.35]);
  assert.deepEqual(window(film(2, 1, 4)), [1, 4]);
});

test("a shot near the end of its clip grows backwards and never past the clip", () => {
  assert.deepEqual(window(film(3, 4, 5)), [1.65, 5]);
  assert.deepEqual(window(film(9, 4, 5)), [0, 5]);
});

test("a voice without a known length leaves the film untouched", () => {
  const document = film(undefined, 1, 2);
  assert.equal(fitFilmToVoices(document), document);
});

test("only new voices on still-matching shot trims may lengthen the cut", () => {
  const snapshot = film(3, 0, 1);
  const live = structuredClone(snapshot);
  const voiceIds = new Set(["voice"]);
  assert.equal(fitFilmToVoices(live, { snapshot, voiceIds: new Set(["soundtrack"]) }), live);
  assert.equal(fitFilmToVoices(live, { shotIds: new Set(["other"]) }), live);
  assert.equal(fitFilmToVoices(live, { snapshot, voiceIds }).timeline?.shots[0].trimEnd, 3.35);
  live.timeline!.shots[0].trimStart = 0.1;
  assert.equal(fitFilmToVoices(live, { snapshot, voiceIds }), live);
  live.timeline!.shots[0].trimStart = 0;
  live.timeline!.shots[0].trimEnd = 1.5;
  assert.equal(fitFilmToVoices(live, { snapshot, voiceIds }), live);
});
