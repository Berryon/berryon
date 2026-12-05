import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placeNextToShape, placePlaceholderNextToShape } from "./canvas-placement";
import { getPlaceholderDimensions } from "./image-assets-helpers";

function mockEditor(existing: Array<{ id: string; x: number; y: number; w: number; h: number }>) {
  return {
    getZoomLevel: () => 1,
    getCurrentPageShapes: () =>
      existing.map((s) => ({ id: s.id as unknown as string, type: "image" })),
    getShapePageBounds: (id: string) => {
      const s = existing.find((x) => x.id === id);
      return s ? { x: s.x, y: s.y, w: s.w, h: s.h } : undefined;
    },
    getViewportPageBounds: () => ({ x: -2000, y: -2000, w: 6000, h: 6000 }),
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

  it("keeps a reframe placeholder clear when another result already occupies the right slot", () => {
    const editor = mockEditor([
      { id: "source", x: 848, y: -152, w: 320, h: 320 },
      { id: "remove-background", x: 1188, y: -152, w: 320, h: 320 },
    ]);

    const position = placePlaceholderNextToShape(editor, "source", "3:2");
    const size = getPlaceholderDimensions("3:2");
    const frame = {
      x: position.x,
      y: position.y - size.height / 2,
      ...size,
    };
    const blocker = { x: 1188, y: -152, width: 320, height: 320 };
    const overlaps =
      frame.x < blocker.x + blocker.width &&
      frame.x + frame.width > blocker.x &&
      frame.y < blocker.y + blocker.height &&
      frame.y + frame.height > blocker.y;

    assert.equal(position.anchorLeft, true);
    assert.equal(
      overlaps,
      false,
      `expected no overlap with blocker, frame=${JSON.stringify(frame)}`,
    );
  });
});
