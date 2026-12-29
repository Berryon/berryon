import assert from "node:assert/strict";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";
import { buildNodeFlowTimeline, updateNodeFlowTimelineShot } from "@/lib/node-flow-timeline";
import { clock, filmCut, frameAt, reorder, startOf, stripFrames, trimBy } from "./film-editor-cut";

function fixture() {
  const doc = createNodeFlowDocument();
  for (const [i, id] of ["a", "pending", "b", "c"].entries())
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: i * 100, y: 0 },
        { id, media: id === "pending" ? undefined : { id, url: `https://test.example/${id}` } },
      ),
    );
  return updateNodeFlowTimelineShot(doc, "a", { trimStart: 1, trimEnd: 3, narration: "Hi" });
}
test("the film clock skips ungenerated shots, lands on the next clip at a cut and holds the last frame", () => {
  const plan = buildNodeFlowTimeline(fixture());
  const cut = filmCut(plan, false);
  assert.equal(cut.shots.length, 3);
  assert.equal(startOf(cut.shots, "b"), 2);
  assert.equal(frameAt(cut.shots, 2)?.shot.nodeId, "b");
  assert.equal(frameAt(cut.shots, cut.totalSeconds)?.shot.nodeId, "c");
  assert.equal(cut.shots[0]?.narration, "");
  assert.equal(plan.shots[0]?.narration, "Hi");
  assert.equal(clock(59.999, true), "01:00.00");
});
test("moving a shot preserves pending nodes and trim limits match the engine", () => {
  const doc = fixture();
  const plan = buildNodeFlowTimeline(reorder(doc, "a", "c"));
  assert.deepEqual(
    plan.shots.map((s) => s.nodeId),
    ["pending", "b", "c", "a"],
  );
  const a = plan.shots[3]!;
  assert.equal(trimBy(a, "start", 10).trimStart, 2.8);
  assert.equal(trimBy(a, "end", -10).trimEnd, 1.2);
  assert.equal(trimBy(a, "end", 100).trimEnd, a.sourceDuration);
  assert.equal(reorder(doc, "gone", "a"), doc);
});
test("zooming the strip adds whole frames instead of stretching them, up to the frame limit", () => {
  for (const zoom of [0.5, 1, 2, 4, 8]) {
    const width = 460 * zoom;
    const strip = stripFrames(width, 64, 16 / 9, 5);
    assert.equal(Math.round(strip.width), 114);
    assert.ok(strip.count * strip.width >= width);
    assert.equal(strip.times.length, strip.count);
    assert.ok(strip.times.every((time, i, all) => time > (all[i - 1] ?? 0) && time < 5));
  }
  const long = stripFrames(33_000, 64, 16 / 9, 45);
  assert.equal(long.times.length, 60);
  assert.ok(long.count > 60);
  assert.equal(long.firstCell(0), 0);
  assert.equal(long.firstCell(60), long.count);
  assert.equal(stripFrames(4, 64, Number.NaN, 0.2).count, 1);
});
