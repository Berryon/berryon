import assert from "node:assert/strict";
import test from "node:test";
import type { Editor } from "tldraw";
import { findNonOverlappingPosition } from "./canvas-position";

interface MockShape {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

function createMockEditor(
  shapes: MockShape[],
  viewport: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 1000, h: 800 },
  zoom = 1,
): Editor {
  return {
    getZoomLevel: () => zoom,
    getCurrentPageShapes: () => shapes.map(({ id }) => ({ id, type: "image" })),
    getShapePageBounds: (id: string) => {
      const s = shapes.find((x) => x.id === id);
      return s ? { x: s.x, y: s.y, w: s.w, h: s.h } : undefined;
    },
    getViewportPageBounds: () => viewport,
  } as unknown as Editor;
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  gap = 0,
): boolean {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

test("findNonOverlappingPosition: empty canvas with no anchor returns viewport center", () => {
  const editor = createMockEditor([], { x: 0, y: 0, w: 1000, h: 800 });
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  assert.equal(x, 1000 / 2 - 320 / 2); // 340
  assert.equal(y, 800 / 2 - 200 / 2); // 300
});

test("findNonOverlappingPosition: empty canvas with anchor returns position right of anchor", () => {
  const editor = createMockEditor([{ id: "a", x: 100, y: 100, w: 200, h: 200 }]);
  const { x, y } = findNonOverlappingPosition(editor, ["a"], 320, 200);
  // anchor is at (100,100) size 200x200; right-of-anchor candidate at m=1 should succeed
  // candidate.x = anchor.cx + xOffset - newW/2 where xOffset = max(200, 320) + 30 = 350
  // anchor.cx = 200, so candidate.x = 200 + 350 - 160 = 390
  // candidate.y = anchor.cy - newH/2 = 200 - 100 = 100
  assert.equal(x, 390);
  assert.equal(y, 100);
});

test("findNonOverlappingPosition: single shape blocks centered candidate, returns right-direction", () => {
  // Viewport 0..1000 x 0..800, center at (500, 400). New shape 320x200 → centered candidate at (340, 300).
  // Put a blocker overlapping that spot.
  const editor = createMockEditor([{ id: "blocker", x: 340, y: 300, w: 320, h: 200 }]);
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  // anchor = viewport center (500, 400), size 0x0 → anchor.cx=500, anchor.cy=400
  // right candidate m=1: xOffset = max(0, 320) + 30 = 350; x = 500 + 350 - 160 = 690; y = 400 - 100 = 300
  assert.equal(x, 690);
  assert.equal(y, 300);
});

test("findNonOverlappingPosition: right and bottom blocked, returns left (cardinal order)", () => {
  // Block centered, right, and bottom candidates; left should be picked.
  // centered: (340,300,320,200); right m=1: (690,300,320,200); bottom m=1:
  //   yOffset = max(0, 200) + 30 = 230; y = 400 + 230 - 100 = 530. So bottom candidate (340,530,320,200).
  const editor = createMockEditor([
    { id: "c", x: 340, y: 300, w: 320, h: 200 }, // blocks centered
    { id: "r", x: 690, y: 300, w: 320, h: 200 }, // blocks right
    { id: "b", x: 340, y: 530, w: 320, h: 200 }, // blocks bottom
  ]);
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  // left m=1: x = 500 - 350 - 160 = -10; y = 300
  assert.equal(x, -10);
  assert.equal(y, 300);
});

test("findNonOverlappingPosition: all 4 cardinals blocked at m=1, returns bottomRight diagonal", () => {
  const editor = createMockEditor(
    [
      { id: "c", x: 340, y: 300, w: 320, h: 200 }, // centered
      { id: "r", x: 690, y: 300, w: 320, h: 200 }, // right m=1
      { id: "l", x: -10, y: 300, w: 320, h: 200 }, // left m=1
      { id: "b", x: 340, y: 530, w: 320, h: 200 }, // bottom m=1
      { id: "t", x: 340, y: 70, w: 320, h: 200 }, // top m=1
    ],
    { x: -1000, y: -1000, w: 3000, h: 2800 }, // expand viewport so all blockers are in it
  );
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  // Viewport center (-1000+1500, -1000+1400) = (500, 400). Same center as before.
  // First 4 cardinals at m=1 blocked; next is bottomRight m=1:
  //   x = 500 + 350 - 160 = 690; y = 400 + 230 - 100 = 530
  assert.equal(x, 690);
  assert.equal(y, 530);
});

test("findNonOverlappingPosition: saturated viewport triggers checked fallback at rightmost edge", () => {
  // Fill a grid tightly so all 40 candidates at m=1..5 are blocked. Use 5x4 grid
  // of 320x200 shapes spaced by 10px so everything overlaps candidates.
  const shapes: MockShape[] = [];
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 4; row++) {
      shapes.push({
        id: `f${col}-${row}`,
        x: -200 + col * 330,
        y: -100 + row * 210,
        w: 320,
        h: 200,
      });
    }
  }
  // Rightmost edge of this field: col=4 → x = -200 + 4*330 = 1120; right edge = 1120 + 320 = 1440.
  const editor = createMockEditor(shapes, { x: -400, y: -400, w: 2000, h: 1400 });
  const result = findNonOverlappingPosition(editor, [], 320, 200);
  for (const s of shapes) {
    const overlap = overlaps(
      { x: result.x, y: result.y, w: 320, h: 200 },
      { x: s.x, y: s.y, w: s.w, h: s.h },
      30,
    );
    assert.equal(overlap, false, `result overlaps shape ${s.id}`);
  }
  assert.ok(result.x >= 1470, `fallback x should be >= rightmost + gap (1470), got ${result.x}`);
});

test("a batch of eleven portrait outputs never reuses an offscreen position", () => {
  const shapes: MockShape[] = [];
  const editor = createMockEditor(shapes, { x: 0, y: 0, w: 1440, h: 920 });
  for (let i = 0; i < 11; i++) {
    const position = findNonOverlappingPosition(editor, [], 480, 640, { gap: 24 });
    const next = { ...position, id: String(i), w: 480, h: 640 };
    assert.ok(!shapes.some((s) => overlaps(next, s, 24)), `overlap at output ${i + 1}`);
    shapes.push(next);
  }
});

test("findNonOverlappingPosition: distant shapes do not displace the centered candidate", () => {
  // Place a shape far outside the viewport; it should not influence placement.
  const editor = createMockEditor([{ id: "far", x: 5000, y: 5000, w: 320, h: 200 }]);
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  // Nothing in viewport → centered candidate accepted.
  assert.equal(x, 340);
  assert.equal(y, 300);
});

test("findNonOverlappingPosition: zoom 0.5 doubles the effective page-unit gap", () => {
  // At zoom 0.5, the 30px screen gap should become 60 page units.
  // Blocker at centered slot; right candidate at m=1 with pageGap=60 should use
  //   xOffset = max(0, 320) + 60 = 380; x = 500 + 380 - 160 = 720.
  const editor = createMockEditor(
    [{ id: "c", x: 340, y: 300, w: 320, h: 200 }],
    { x: 0, y: 0, w: 1000, h: 800 },
    0.5,
  );
  const { x, y } = findNonOverlappingPosition(editor, [], 320, 200);
  assert.equal(x, 720);
  assert.equal(y, 300);
});
