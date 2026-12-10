import assert from "node:assert/strict";
import test from "node:test";
import type { TLShape, TLShapeId } from "tldraw";
import { buildLayerRecomposePrompt, isDecomposedGroupShape } from "./decomposed-group-toolbar";

test("decomposed-group-toolbar re-exports decomposed group detector and recompose prompt builder", () => {
  const group = {
    id: "shape:decomposed" as TLShapeId,
    type: "group",
    meta: { decompositionSourceId: "shape:orig" },
  } as unknown as TLShape;

  const editor = {
    getShape: () => group,
    getSortedChildIdsForParent: () => [],
  };

  assert.equal(isDecomposedGroupShape(editor, group), true);
  assert.match(
    buildLayerRecomposePrompt(true),
    /Preserve the exact object layout, positions, scales, rotations/,
  );
  assert.match(buildLayerRecomposePrompt(false), /ambient occlusion/);
});
