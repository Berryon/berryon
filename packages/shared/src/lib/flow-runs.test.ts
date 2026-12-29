import { expect, it } from "vitest";
import { compactNodeFlowRun, createNodeFlowDocument } from "../schemas/node-flow";
import { attachFlowResults, flowStepMatches } from "./flow-runs";
import { buildNodeFlowSubmission } from "./node-flow-input";

it("projects a terminal take only once and distinguishes moves from input edits", () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push({
    id: "a",
    type: "image",
    position: { x: 0, y: 0 },
    title: "A",
    draft: { count: 1, prompt: "scene" },
    media: null,
    origin: null,
  });
  const sub = buildNodeFlowSubmission(doc, "a", crypto.randomUUID(), crypto.randomUUID());
  const receipt = compactNodeFlowRun({
    ...sub,
    taskId: sub.id,
    status: "succeeded",
    results: [
      { mediaType: "image", mediaId: crypto.randomUUID(), url: "https://img.berryon.ai/test.png" },
    ],
  });
  const live = structuredClone(doc);
  live.nodes[0].position.x = 64;
  expect(flowStepMatches(doc, live, "a")).toBe(true);
  const next = attachFlowResults(live, [receipt, receipt]);
  expect(next.nodes[0].position.x).toBe(64);
  expect(next.nodes[0].origin?.runId).toBe(sub.id);
  expect(next.runs).toHaveLength(1);
  expect(flowStepMatches(doc, next, "a")).toBe(false);
  live.nodes[0].draft.prompt = "another";
  expect(flowStepMatches(doc, live, "a")).toBe(false);
});

it("skips invalid audio receipts without losing other attachments or fitting an unrelated voice", () => {
  const doc = createNodeFlowDocument();
  for (const id of ["clip", "voice", "music", "bad"])
    doc.nodes.push({
      id,
      type: id === "clip" ? "video" : "audio",
      position: { x: 0, y: 0 },
      title: id,
      draft: { count: 1, prompt: "" },
      media: id === "voice" ? { id: "old", url: "https://cdn.test/old.mp3", duration: 4 } : null,
      origin: null,
    });
  doc.timeline = {
    shots: [{ nodeId: "clip", trimEnd: 1, voiceoverNodeId: "voice" }],
    transition: "cut",
    audio: { musicNodeId: "music" },
  };
  const next = attachFlowResults(doc, [
    {
      kind: "audio",
      nodeId: "bad",
      media: { id: "invalid", url: "https://cdn.test/invalid", duration: -1 },
    },
    {
      kind: "audio",
      nodeId: "music",
      media: { id: "track", url: "https://cdn.test/track.mp3", duration: 20 },
    },
  ]);
  expect(next.nodes[3].media).toBeNull();
  expect(next.nodes[2].media?.id).toBe("track");
  expect(next.timeline?.shots[0].trimEnd).toBe(1);
});
