import assert from "node:assert/strict";
import test from "node:test";
import type { ImageMeta } from "@/lib/image-assets";
import type { TFunction } from "i18next";
import type { TLAsset, TLAssetId, TLShape } from "tldraw";
import { type LayerItem, buildLayerItems } from "./layer-item-utils";

// Tests for the visibility (opacity) and lock fields on LayerItem.
// Separate from layer-item-utils.test.ts to keep each file under the
// 500-line pre-commit threshold.

const mockT = ((key: string) => key) as unknown as TFunction;

type ShapeFactoryInput = {
  id: string;
  type: string;
  meta?: Record<string, unknown>;
  props?: Record<string, unknown>;
  opacity?: number;
  isLocked?: boolean;
};

function makeShape(input: ShapeFactoryInput): TLShape {
  return {
    id: input.id as TLShape["id"],
    type: input.type,
    meta: input.meta ?? {},
    props: input.props ?? {},
    opacity: input.opacity ?? 1,
    isLocked: input.isLocked ?? false,
  } as unknown as TLShape;
}

function makeImageAsset(id: string, src: string): TLAsset {
  return {
    id: id as TLAssetId,
    type: "image",
    typeName: "asset",
    props: {
      name: "img.png",
      src,
      w: 100,
      h: 100,
      mimeType: "image/png",
      isAnimated: false,
    },
    meta: {},
  } as unknown as TLAsset;
}

test("buildLayerItems: maps shape.opacity === 0 to isHidden and shape.isLocked to isLocked", () => {
  const imageAsset = makeImageAsset("asset:a", "https://cdn.example/a.png");

  const hidden = makeShape({
    id: "shape:hidden",
    type: "image",
    meta: { source: "uploaded", name: "Hidden" } as ImageMeta,
    props: { assetId: imageAsset.id },
    opacity: 0,
  });
  const locked = makeShape({
    id: "shape:locked",
    type: "image",
    meta: { source: "uploaded", name: "Locked" } as ImageMeta,
    props: { assetId: imageAsset.id },
    isLocked: true,
  });
  const hiddenAndLocked = makeShape({
    id: "shape:both",
    type: "image",
    meta: { source: "uploaded", name: "Both" } as ImageMeta,
    props: { assetId: imageAsset.id },
    opacity: 0,
    isLocked: true,
  });
  const normal = makeShape({
    id: "shape:normal",
    type: "image",
    meta: { source: "uploaded", name: "Normal" } as ImageMeta,
    props: { assetId: imageAsset.id },
  });

  const editor = {
    getCurrentPageShapesSorted: () => [normal, hidden, locked, hiddenAndLocked],
    getAssets: () => [imageAsset],
  };

  const items = buildLayerItems(editor, mockT);
  const byId = new Map<string, LayerItem>(items.map((i) => [i.id as string, i]));

  assert.equal(byId.get("shape:hidden")?.isHidden, true);
  assert.equal(byId.get("shape:hidden")?.isLocked, false);

  assert.equal(byId.get("shape:locked")?.isHidden, false);
  assert.equal(byId.get("shape:locked")?.isLocked, true);

  assert.equal(byId.get("shape:both")?.isHidden, true);
  assert.equal(byId.get("shape:both")?.isLocked, true);

  assert.equal(byId.get("shape:normal")?.isHidden, false);
  assert.equal(byId.get("shape:normal")?.isLocked, false);
});

test("buildLayerItems: opacity between 0 and 1 is NOT treated as hidden", () => {
  // Only opacity === 0 counts as hidden. Partial transparency stays visible —
  // it's a styling choice the user made, not a "hide" toggle.
  const imageAsset = makeImageAsset("asset:a", "https://cdn.example/a.png");
  const shape = makeShape({
    id: "shape:faded",
    type: "image",
    meta: { source: "uploaded", name: "Faded" } as ImageMeta,
    props: { assetId: imageAsset.id },
    opacity: 0.3,
  });

  const editor = {
    getCurrentPageShapesSorted: () => [shape],
    getAssets: () => [imageAsset],
  };

  const items = buildLayerItems(editor, mockT);
  assert.equal(items[0].isHidden, false);
});
