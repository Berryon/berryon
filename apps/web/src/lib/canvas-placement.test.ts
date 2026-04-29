import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placeNextToShape } from "./canvas-placement";

function mockEditor(existing: Array<{ id: string; x: number; y: number; w: number; h: number }>) {
  return {
    getZoomLevel: () => 1,
    getCurrentPageShapes: () =>
      existing.map((s) => ({ id: s.id as unknown as string, type: "image" })),
    getShapePageBounds: (id: string) => {
      const s = existing.find((x) => x.id === id);
      return s ? { x: s.x, y: s.y, w: s.w, h: s.h } : undefined;
    },
    getViewportPageBounds: () => ({ x: 0, y: 0, w: 4000, h: 4000 }),
  } as unknown as Parameters<typeof placeNextToShape>[0];
}

describe("placeNextToShape", () => {
  it("places a new box to the right of the source", () => {
    const editor = mockEditor([{ id: "src", x: 100, y: 100, w: 200, h: 200 }]);
    const pos = placeNextToShape(editor, "src", { width: 200, height: 200 });
    // Exact coordinates depend on findNonOverlappingPosition internals; only
    // verify the result lands to the right of the source (x > src.x + src.w).
    assert.ok(pos.x >= 300, `expected x >= 300, got ${pos.x}`);
  });

  it("falls back to another direction when the right side is occupied", () => {
    const editor = mockEditor([
      { id: "src", x: 100, y: 100, w: 200, h: 200 },
      { id: "blocker", x: 300, y: 100, w: 200, h: 200 },
    ]);
    const pos = placeNextToShape(editor, "src", { width: 200, height: 200 });
    // Either below, above, or far-right with bigger multiplier. Only requirement:
    // the new box doesn't overlap the blocker.
    const blockerRight = 500;
    const newRight = pos.x + 200;
    const blockerBottom = 300;
    const newBottom = pos.y + 200;
    const overlaps =
      pos.x < blockerRight && newRight > 300 && pos.y < blockerBottom && newBottom > 100;
    assert.equal(overlaps, false, `expected no overlap with blocker, pos=${JSON.stringify(pos)}`);
  });
});
