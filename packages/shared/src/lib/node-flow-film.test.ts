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
