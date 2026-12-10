import assert from "node:assert/strict";
import test from "node:test";
import type { TLShape, TLShapeId } from "tldraw";
import {
  buildLayerRecomposePrompt,
  getDecomposedGroupAspectRatio,
  isDecomposedGroupShape,
  resolveDecomposedGroupOriginalUrl,
} from "./decomposed-group-utils";

function makeEditor(
  shapes: Record<string, TLShape>,
  children: Record<string, TLShapeId[]> = {},
  assets: Record<string, { type: "image"; props: { src: string } }> = {},
) {
  return {
    getShape: (id: TLShapeId) => shapes[id],
    getSortedChildIdsForParent: (id: TLShapeId) => children[id] ?? [],
    getAsset: (id: string) => assets[id],
  };
}

test("isDecomposedGroupShape detects groups by exportBounds, decompositionSourceId, or decomposed-layer child", () => {
  const byExportBounds = {
    id: "shape:g1" as TLShapeId,
    type: "group",
    meta: { exportBounds: { x: 0, y: 0, w: 400, h: 400 } },
  } as unknown as TLShape;
  const bySourceId = {
    id: "shape:g2" as TLShapeId,
    type: "group",
    meta: { decompositionSourceId: "shape:src" },
  } as unknown as TLShape;
  const byChild = {
    id: "shape:g3" as TLShapeId,
    type: "group",
    meta: {},
  } as unknown as TLShape;
  const childLayer = {
    id: "shape:c1" as TLShapeId,
    type: "image",
    meta: { source: "decomposed-layer" },
  } as unknown as TLShape;
  const plainGroup = {
    id: "shape:g4" as TLShapeId,
    type: "group",
    meta: {},
  } as unknown as TLShape;
  const nonGroup = {
    id: "shape:img" as TLShapeId,
    type: "image",
    meta: { exportBounds: { x: 0, y: 0, w: 100, h: 100 } },
  } as unknown as TLShape;

  const editor = makeEditor(
    {
      "shape:g1": byExportBounds,
      "shape:g2": bySourceId,
      "shape:g3": byChild,
      "shape:c1": childLayer,
      "shape:g4": plainGroup,
      "shape:img": nonGroup,
    },
    { "shape:g3": ["shape:c1" as TLShapeId] },
  );

  assert.equal(isDecomposedGroupShape(editor, byExportBounds), true);
  assert.equal(isDecomposedGroupShape(editor, bySourceId), true);
  assert.equal(isDecomposedGroupShape(editor, byChild), true);
  assert.equal(isDecomposedGroupShape(editor, plainGroup), false);
  assert.equal(isDecomposedGroupShape(editor, nonGroup), false);
});

test("resolveDecomposedGroupOriginalUrl resolves https asset url and ignores data/missing sources", () => {
  const group = {
    id: "shape:g1" as TLShapeId,
    type: "group",
    meta: { decompositionSourceId: "shape:src" },
  } as unknown as TLShape;
  const srcShape = {
    id: "shape:src" as TLShapeId,
    type: "image",
    props: { assetId: "asset:1" },
    meta: {},
  } as unknown as TLShape;

  const validEditor = makeEditor(
    { "shape:g1": group, "shape:src": srcShape },
    {},
    { "asset:1": { type: "image", props: { src: "https://cdn.berryon.ai/orig.png" } } },
  );
  assert.equal(
    resolveDecomposedGroupOriginalUrl(validEditor as never, group),
    "https://cdn.berryon.ai/orig.png",
  );

  const dataUrlEditor = makeEditor(
    { "shape:g1": group, "shape:src": srcShape },
    {},
    { "asset:1": { type: "image", props: { src: "data:image/png;base64,AAA" } } },
  );
  assert.equal(resolveDecomposedGroupOriginalUrl(dataUrlEditor as never, group), null);
});

test("buildLayerRecomposePrompt preserves layout and harmonizes lighting/shadows with optional original ref", () => {
  const withoutOriginal = buildLayerRecomposePrompt(false);
  assert.match(withoutOriginal, /Preserve the exact object layout, positions, scales, rotations/);
  assert.match(withoutOriginal, /contact shadows, ambient occlusion/);
  assert.doesNotMatch(withoutOriginal, /Reference image 2/);

  const withOriginal = buildLayerRecomposePrompt(true);
  assert.match(withOriginal, /Reference image 2/);
  assert.match(withOriginal, /without reverting any layout edits from image 1/);
});

test("getDecomposedGroupAspectRatio returns nearest aspect ratio or auto", () => {
  assert.equal(getDecomposedGroupAspectRatio(1600, 900), "16:9");
  assert.equal(getDecomposedGroupAspectRatio(0, 900), "auto");
});
