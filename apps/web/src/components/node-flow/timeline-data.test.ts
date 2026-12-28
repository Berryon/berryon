import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument, nodeFlowDocumentSchema } from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";
import { appendFilmClips } from "./timeline-data";

test("a batch appends finished clips once in selection order without changing existing edits", () => {
  const doc = createNodeFlowDocument();
  for (const id of ["a", "waiting", "b", "c"])
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 0, y: 0 },
        { id, media: id === "waiting" ? undefined : { id, url: `https://cdn.test/${id}.mp4` } },
      ),
    );
  doc.timeline = { shots: [{ nodeId: "a" }, { nodeId: "waiting" }], transition: "fade" };
  const before = updateNodeFlowTimelineShot(doc, "a", {
    narration: "Caption",
    trimStart: 1,
    trimEnd: 3,
  });
  const next = appendFilmClips(before, ["c", "deleted", "a", "waiting", "c", "b"]);
  const plan = buildNodeFlowTimeline(nodeFlowDocumentSchema.parse(next));
  assert.deepEqual(
    plan.shots.map((s) => s.nodeId),
    ["a", "waiting", "c", "b"],
  );
  assert.equal(plan.shots[0]?.duration, 2);
  assert.equal(plan.shots[0]?.narration, "Caption");
  assert.equal(plan.transition, "fade");
  assert.equal(appendFilmClips(next, ["c", "waiting"]), next);
});
