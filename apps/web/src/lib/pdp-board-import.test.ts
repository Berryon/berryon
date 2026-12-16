import assert from "node:assert/strict";
import { after, test } from "node:test";
import type { Editor } from "tldraw";
import { installDomTestGlobals } from "./dom-test-setup";
import { applyPdpBoardToCanvas, buildPdpBoardShapes } from "./pdp-board-import";

const dom = installDomTestGlobals();
after(() => dom.restore());

const board = {
  version: 1 as const,
  packId: "sample-pack",
  width: 400,
  height: 300,
  styleLock: {
    name: "Neutral",
    palette: {
      background: "#FFFFFF",
      surface: "#F5F5F5",
      ink: "#111111",
      accent: "#CC3344",
      secondary: "#336699",
    },
    temperature: "neutral" as const,
    typePair: {
      headlineFont: "inter",
      bodyFont: "inter",
      headlineWeight: 700,
      tracking: "normal" as const,
    },
    background: { kind: "paper" as const, note: "soft" },
    light: { direction: "front" as const, quality: "soft" as const, note: "even" },
    radius: { cardPx: 12, imagePx: 8 },
    iconStroke: 1,
  },
  nodes: [
    {
      type: "image" as const,
      id: "hero",
      x: 0,
      y: 0,
      w: 300,
      h: 200,
      src: "hero.png",
      radius: 8,
      overlay: {
        zone: "bottom" as const,
        padding: 12,
        items: [{ kind: "headline" as const, text: "A product headline that wraps" }],
      },
    },
  ],
};

function makeEditor(
  options: {
    readonly?: boolean;
    existingShapes?: number;
    maxShapesPerPage?: number;
    textBottom?: number;
  } = {},
) {
  const shapes = new Map<string, { id: string; type: string; x: number; y: number }>();
  const boundsLookups: string[] = [];
  const updates: Array<{ id: string; y: number }> = [];
  const editor = {
    options: { maxShapesPerPage: options.maxShapesPerPage ?? 100 },
    getIsReadonly: () => options.readonly ?? false,
    getCurrentPageId: () => "page:current",
    getPageShapeIds: () =>
      new Set(Array.from({ length: options.existingShapes ?? 0 }, (_, i) => `shape:existing-${i}`)),
    createAssets: () => {},
    createShape: (shape: { id: string; type: string; x: number; y: number }) =>
      shapes.set(shape.id, shape),
    getShapePageBounds: (id: string) => {
      boundsLookups.push(id);
      if (!id.startsWith("shape:")) return undefined;
      if (id === "shape:pdp-sample-pack-hero") return { x: 0, y: 0, w: 300, h: 200, maxY: 200 };
      if (id === "shape:pdp-sample-pack-hero-text-0") {
        return {
          x: 0,
          y: 0,
          w: 276,
          h: options.textBottom ?? 220,
          maxY: options.textBottom ?? 220,
        };
      }
      return undefined;
    },
    getShape: (id: string) => shapes.get(id),
    updateShape: (shape: { id: string; type: string; y: number }) => {
      updates.push({ id: shape.id, y: shape.y });
      const current = shapes.get(shape.id);
      if (current) shapes.set(shape.id, { ...current, ...shape });
    },
    setSelectedShapes: () => {},
  } as unknown as Editor;
  return { editor, shapes, boundsLookups, updates };
}

test("buildPdpBoardShapes rejects image URLs with unsafe protocols", () => {
  assert.throws(
    () => buildPdpBoardShapes(board, { resolveImageSrc: () => "javascript:alert(1)" }),
    /must be http\(s\) or data/,
  );
});

test("applyPdpBoardToCanvas refuses read-only and over-capacity pages before writes", () => {
  const readonly = makeEditor({ readonly: true });
  assert.throws(
    () =>
      applyPdpBoardToCanvas(readonly.editor, board, {
        resolveImageSrc: () => "https://cdn.test/hero.png",
      }),
    /read-only/,
  );
  assert.equal(readonly.shapes.size, 0);

  const full = makeEditor({ existingShapes: 9, maxShapesPerPage: 10 });
  assert.throws(
    () =>
      applyPdpBoardToCanvas(full.editor, board, {
        resolveImageSrc: () => "https://cdn.test/hero.png",
      }),
    /Not enough room/,
  );
  assert.equal(full.shapes.size, 0);
});

test("applyPdpBoardToCanvas looks up the image by its tldraw ID and corrects text overflow", () => {
  const { editor, boundsLookups, updates } = makeEditor({ textBottom: 220 });
  const built = buildPdpBoardShapes(board, { resolveImageSrc: () => "https://cdn.test/hero.png" });
  const originalTextY = built.shapes.find(
    (shape) => shape.id === "shape:pdp-sample-pack-hero-text-0",
  )?.y;
  applyPdpBoardToCanvas(editor, board, { resolveImageSrc: () => "https://cdn.test/hero.png" });

  assert.ok(boundsLookups.includes("shape:pdp-sample-pack-hero"));
  assert.deepEqual(updates, [
    { id: "shape:pdp-sample-pack-hero-text-0", y: Number(originalTextY) - 32 },
  ]);
});

test("overlay correction leaves unrelated text with the same ID prefix in place", () => {
  const { editor, shapes, boundsLookups, updates } = makeEditor();
  const caption = {
    type: "text" as const,
    id: "hero-text-caption",
    x: 0,
    y: 250,
    w: 300,
    text: "Caption",
    font: "body" as const,
    size: 16,
    weight: 400,
    color: "#111111",
    lineHeight: 1.2,
  };
  applyPdpBoardToCanvas(
    editor,
    { ...board, nodes: [...board.nodes, caption] },
    { resolveImageSrc: () => "https://cdn.test/hero.png" },
  );
  const captionId = "shape:pdp-sample-pack-hero-text-caption";
  assert.equal(shapes.get(captionId)?.y, caption.y);
  assert.ok(!boundsLookups.includes(captionId));
  assert.deepEqual(
    updates.map(({ id }) => id),
    ["shape:pdp-sample-pack-hero-text-0"],
  );
  const collision = makeEditor();
  const imported = applyPdpBoardToCanvas(
    collision.editor,
    { ...board, nodes: [...board.nodes, { ...caption, id: "hero-text-0" }] },
    { resolveImageSrc: () => "https://cdn.test/hero.png" },
  );
  assert.equal(new Set(imported.shapeIds).size, 3);
  assert.equal(collision.shapes.get("shape:pdp-sample-pack-hero-text-0")?.y, caption.y);
});
