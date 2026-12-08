import assert from "node:assert/strict";
import test from "node:test";
import type { TFunction } from "i18next";
import type { TLAsset, TLAssetId, TLShape } from "tldraw";
import type { ImageMeta } from "@/lib/image-assets";
import {
  buildLayerItems,
  getLayerDisplayName,
  getLayerThumbnailUrl,
  getLayerType,
  type LayerItem,
} from "./layer-item-utils";

// ---------------------------------------------------------------------------
// Helpers — keep the tldraw surface minimal. We only type what we touch.
// ---------------------------------------------------------------------------

/**
 * Mock `t`: returns the key it was given. This matches the shape the real
 * i18next TFunction produces when no matching resource is found, which is
 * exactly what we want for assertions.
 */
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
    // The helpers only read a small subset of TLShape — cast to satisfy.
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

function makeVideoAsset(id: string, src: string): TLAsset {
  return {
    id: id as TLAssetId,
    type: "video",
    typeName: "asset",
    props: {
      name: "video.mp4",
      src,
      w: 100,
      h: 100,
      mimeType: "video/mp4",
      isAnimated: true,
    },
    meta: {},
  } as unknown as TLAsset;
}

/** Minimal TipTap doc: a single paragraph with the given text. */
function richTextOf(text: string): Record<string, unknown> {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: text ? [{ type: "text", text }] : undefined,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// getLayerType
// ---------------------------------------------------------------------------

test("getLayerType: image shape returns image", () => {
  assert.equal(getLayerType({ type: "image" }), "image");
});

test("getLayerType: video shape returns video", () => {
  assert.equal(getLayerType({ type: "video" }), "video");
});

test("getLayerType: text shape returns text", () => {
  assert.equal(getLayerType({ type: "text" }), "text");
});

test("getLayerType: other shape types remain visible", () => {
  assert.equal(getLayerType({ type: "geo" }), "shape");
  assert.equal(getLayerType({ type: "draw" }), "shape");
  assert.equal(getLayerType({ type: "arrow" }), "shape");
  assert.equal(getLayerType({ type: "note" }), "shape");
  assert.equal(getLayerType({ type: "typography" }), "shape");
});

// ---------------------------------------------------------------------------
// getLayerDisplayName — image/video prefer meta.name with i18n fallback
// ---------------------------------------------------------------------------

test("getLayerDisplayName: image uses meta.name when set", () => {
  const meta: ImageMeta = { source: "uploaded", name: "My Hero Shot" };
  const shape = makeShape({ id: "shape:1", type: "image", meta });
  assert.equal(getLayerDisplayName(shape, "image", mockT), "My Hero Shot");
});

test("getLayerDisplayName: video uses meta.name when set", () => {
  const meta: ImageMeta = { source: "ai-generated", name: "Scene 1" };
  const shape = makeShape({ id: "shape:2", type: "video", meta });
  assert.equal(getLayerDisplayName(shape, "video", mockT), "Scene 1");
});

test("getLayerDisplayName: frame uses its props.name title", () => {
  const shape = makeShape({ id: "shape:frame", type: "frame", props: { name: "Sketch board" } });
  assert.equal(getLayerDisplayName(shape, "shape", mockT), "Sketch board");
});

test("getLayerDisplayName: image with missing meta.name falls back to i18n key", () => {
  const shape = makeShape({ id: "shape:3", type: "image", meta: { source: "uploaded" } });
  assert.equal(getLayerDisplayName(shape, "image", mockT), "layers.untitled.image");
});

test("getLayerDisplayName: video with whitespace-only meta.name falls back to i18n key", () => {
  const meta: ImageMeta = { source: "uploaded", name: "   \t  " };
  const shape = makeShape({ id: "shape:4", type: "video", meta });
  assert.equal(getLayerDisplayName(shape, "video", mockT), "layers.untitled.video");
});

test("getLayerDisplayName: image with completely empty meta still falls back", () => {
  const shape = makeShape({ id: "shape:5", type: "image" });
  assert.equal(getLayerDisplayName(shape, "image", mockT), "layers.untitled.image");
});

test("getLayerDisplayName: image name is trimmed", () => {
  const meta: ImageMeta = { source: "uploaded", name: "  padded  " };
  const shape = makeShape({ id: "shape:6", type: "image", meta });
  assert.equal(getLayerDisplayName(shape, "image", mockT), "padded");
});

test("getLayerDisplayName: image name longer than 40 chars is truncated with ellipsis", () => {
  const longName = "a".repeat(60);
  const meta: ImageMeta = { source: "uploaded", name: longName };
  const shape = makeShape({ id: "shape:7", type: "image", meta });
  const out = getLayerDisplayName(shape, "image", mockT);
  assert.equal(out, `${"a".repeat(40)}…`);
  // Sanity: truncated form keeps the ellipsis, so it's strictly longer than 40
  // characters but the visible prefix is exactly 40.
  assert.ok(out.startsWith("a".repeat(40)));
  assert.ok(out.endsWith("…"));
});

test("getLayerDisplayName: image name exactly 40 chars is returned unchanged", () => {
  const exact = "x".repeat(40);
  const meta: ImageMeta = { source: "uploaded", name: exact };
  const shape = makeShape({ id: "shape:8", type: "image", meta });
  assert.equal(getLayerDisplayName(shape, "image", mockT), exact);
});

// ---------------------------------------------------------------------------
// getLayerDisplayName — text extracts plain text from richText
// ---------------------------------------------------------------------------

test("getLayerDisplayName: text extracts plain text from richText", () => {
  const shape = makeShape({
    id: "shape:9",
    type: "text",
    props: { richText: richTextOf("Hello world") },
  });
  assert.equal(getLayerDisplayName(shape, "text", mockT), "Hello world");
});

test("getLayerDisplayName: text joins multiple paragraphs with newlines", () => {
  const multi = {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Line one" }] },
      { type: "paragraph", content: [{ type: "text", text: "Line two" }] },
    ],
  };
  const shape = makeShape({ id: "shape:10", type: "text", props: { richText: multi } });
  assert.equal(getLayerDisplayName(shape, "text", mockT), "Line one\nLine two");
});

test("getLayerDisplayName: text concatenates sibling text nodes in a paragraph", () => {
  const nested = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Bold " },
          { type: "text", text: "and ", marks: [{ type: "italic" }] },
          { type: "text", text: "plain." },
        ],
      },
    ],
  };
  const shape = makeShape({ id: "shape:11", type: "text", props: { richText: nested } });
  assert.equal(getLayerDisplayName(shape, "text", mockT), "Bold and plain.");
});

test("getLayerDisplayName: text with empty richText falls back to i18n key", () => {
  const shape = makeShape({
    id: "shape:12",
    type: "text",
    props: { richText: richTextOf("") },
  });
  assert.equal(getLayerDisplayName(shape, "text", mockT), "layers.untitled.text");
});

test("getLayerDisplayName: text with missing richText falls back to i18n key", () => {
  const shape = makeShape({ id: "shape:13", type: "text", props: {} });
  assert.equal(getLayerDisplayName(shape, "text", mockT), "layers.untitled.text");
});

test("getLayerDisplayName: text longer than 40 chars is truncated", () => {
  const long = "word ".repeat(20).trim(); // 99 chars
  const shape = makeShape({
    id: "shape:14",
    type: "text",
    props: { richText: richTextOf(long) },
  });
  const out = getLayerDisplayName(shape, "text", mockT);
  assert.equal(out, `${long.slice(0, 40)}…`);
});

test("getLayerDisplayName: text with hardBreak concatenates without a newline", () => {
  // Guards the documented walker scope: nested hardBreak nodes don't emit a
  // visual separator. Canvas-authored text can't produce these today, but we
  // lock in the current behavior so a future refactor makes it a conscious choice.
  const richText = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "A" }, { type: "hardBreak" }, { type: "text", text: "B" }],
      },
    ],
  };
  const shape = makeShape({ id: "shape:hb", type: "text", props: { richText } });
  const out = getLayerDisplayName(shape, "text", mockT);
  assert.equal(out, "AB");
});

// ---------------------------------------------------------------------------
// getLayerThumbnailUrl
// ---------------------------------------------------------------------------

test("getLayerThumbnailUrl: image with matching asset returns asset src", () => {
  const assetId = "asset:img-1" as TLAssetId;
  const assets = new Map<TLAssetId, TLAsset>([
    [assetId, makeImageAsset("asset:img-1", "https://cdn.example/a.png")],
  ]);
  const shape = makeShape({ id: "shape:15", type: "image", props: { assetId } });
  assert.equal(getLayerThumbnailUrl(shape, "image", assets), "https://cdn.example/a.png");
});

test("getLayerThumbnailUrl: video with matching R2 asset returns a poster URL", () => {
  const assetId = "asset:vid-1" as TLAssetId;
  const assets = new Map<TLAssetId, TLAsset>([
    [assetId, makeVideoAsset("asset:vid-1", "https://img.berryon.ai/projects/p/v.mp4")],
  ]);
  const shape = makeShape({ id: "shape:16", type: "video", props: { assetId } });
  assert.equal(
    getLayerThumbnailUrl(shape, "video", assets),
    "https://img.berryon.ai/cdn-cgi/media/mode=frame,time=1s,width=96,height=96,fit=cover,format=jpg/https://img.berryon.ai/projects/p/v.mp4",
  );
});

test("getLayerThumbnailUrl: image with no matching asset returns null (no throw)", () => {
  const assets = new Map<TLAssetId, TLAsset>();
  const shape = makeShape({
    id: "shape:17",
    type: "image",
    props: { assetId: "asset:missing" as TLAssetId },
  });
  assert.equal(getLayerThumbnailUrl(shape, "image", assets), null);
});

test("getLayerThumbnailUrl: image with no assetId at all returns null", () => {
  const assets = new Map<TLAssetId, TLAsset>();
  const shape = makeShape({ id: "shape:18", type: "image", props: {} });
  assert.equal(getLayerThumbnailUrl(shape, "image", assets), null);
});

test("getLayerThumbnailUrl: text shape returns null regardless of assets", () => {
  const assetId = "asset:img-99" as TLAssetId;
  const assets = new Map<TLAssetId, TLAsset>([
    [assetId, makeImageAsset("asset:img-99", "https://cdn.example/x.png")],
  ]);
  const shape = makeShape({
    id: "shape:19",
    type: "text",
    props: { richText: richTextOf("hi") },
  });
  assert.equal(getLayerThumbnailUrl(shape, "text", assets), null);
});

// ---------------------------------------------------------------------------
// buildLayerItems
// ---------------------------------------------------------------------------

test("buildLayerItems: returns items in topmost-first order", () => {
  const imageAsset = makeImageAsset("asset:a", "https://cdn.example/a.png");
  const videoAsset = makeVideoAsset("asset:b", "https://cdn.example/b.mp4");

  const shapeA = makeShape({
    id: "shape:a",
    type: "image",
    meta: { source: "uploaded", name: "A" } as ImageMeta,
    props: { assetId: imageAsset.id },
  });
  const shapeB = makeShape({
    id: "shape:b",
    type: "video",
    meta: { source: "uploaded", name: "B" } as ImageMeta,
    props: { assetId: videoAsset.id },
  });
  const shapeC = makeShape({
    id: "shape:c",
    type: "text",
    props: { richText: richTextOf("C") },
  });

  const editor = {
    // tldraw returns bottom-to-top z-order.
    getCurrentPageShapesSorted: () => [shapeA, shapeB, shapeC],
    getAssets: () => [imageAsset, videoAsset],
  };

  const items = buildLayerItems(editor, mockT);
  assert.deepEqual(
    items.map((i) => i.id),
    ["shape:c", "shape:b", "shape:a"],
  );
});

test("buildLayerItems: includes every shape type", () => {
  const imageAsset = makeImageAsset("asset:a", "https://cdn.example/a.png");

  const shapeImage = makeShape({
    id: "shape:img",
    type: "image",
    meta: { source: "uploaded", name: "Img" } as ImageMeta,
    props: { assetId: imageAsset.id },
  });
  const shapeGeo = makeShape({ id: "shape:geo", type: "geo" });
  const shapeDraw = makeShape({ id: "shape:draw", type: "draw" });
  const shapeText = makeShape({
    id: "shape:txt",
    type: "text",
    props: { richText: richTextOf("hi") },
  });

  const editor = {
    getCurrentPageShapesSorted: () => [shapeGeo, shapeImage, shapeDraw, shapeText],
    getAssets: () => [imageAsset],
  };

  const items = buildLayerItems(editor, mockT);
  assert.equal(items.length, 4);
  assert.deepEqual(
    items.map((i) => i.id),
    ["shape:txt", "shape:draw", "shape:img", "shape:geo"],
  );
});

test("buildLayerItems: populates name and thumbnailUrl correctly per type", () => {
  const imageAsset = makeImageAsset("asset:img", "https://img.berryon.ai/projects/p/img.png");
  const videoAsset = makeVideoAsset("asset:vid", "https://img.berryon.ai/projects/p/vid.mp4");

  const imgShape = makeShape({
    id: "shape:img",
    type: "image",
    meta: { source: "uploaded", name: "Photo" } as ImageMeta,
    props: { assetId: imageAsset.id },
  });
  const videoShape = makeShape({
    id: "shape:vid",
    type: "video",
    meta: { source: "uploaded" } as ImageMeta, // no name -> fallback
    props: { assetId: videoAsset.id },
  });
  const textShape = makeShape({
    id: "shape:txt",
    type: "text",
    props: { richText: richTextOf("Caption") },
  });

  const editor = {
    getCurrentPageShapesSorted: () => [imgShape, videoShape, textShape],
    getAssets: () => [imageAsset, videoAsset],
  };

  const items = buildLayerItems(editor, mockT);
  const byId = new Map<string, LayerItem>(items.map((i) => [i.id as string, i]));

  const img = byId.get("shape:img");
  assert.ok(img, "image item present");
  assert.equal(img.type, "image");
  assert.equal(img.name, "Photo");
  assert.equal(img.thumbnailUrl, "https://img.berryon.ai/projects/p/img.png");

  const vid = byId.get("shape:vid");
  assert.ok(vid, "video item present");
  assert.equal(vid.type, "video");
  assert.equal(vid.name, "layers.untitled.video");
  assert.equal(
    vid.thumbnailUrl,
    "https://img.berryon.ai/cdn-cgi/media/mode=frame,time=1s,width=96,height=96,fit=cover,format=jpg/https://img.berryon.ai/projects/p/vid.mp4",
  );

  const txt = byId.get("shape:txt");
  assert.ok(txt, "text item present");
  assert.equal(txt.type, "text");
  assert.equal(txt.name, "Caption");
  assert.equal(txt.thumbnailUrl, null);
});

test("buildLayerItems: image with dangling assetId yields item with null thumbnail", () => {
  const imgShape = makeShape({
    id: "shape:ghost",
    type: "image",
    meta: { source: "uploaded", name: "Ghost" } as ImageMeta,
    props: { assetId: "asset:missing" as TLAssetId },
  });

  const editor = {
    getCurrentPageShapesSorted: () => [imgShape],
    getAssets: () => [],
  };

  const items = buildLayerItems(editor, mockT);
  assert.equal(items.length, 1);
  assert.equal(items[0].thumbnailUrl, null);
  assert.equal(items[0].name, "Ghost");
});

test("buildLayerItems: empty canvas returns empty array", () => {
  const editor = {
    getCurrentPageShapesSorted: () => [],
    getAssets: () => [],
  };
  assert.deepEqual(buildLayerItems(editor, mockT), []);
});

test("groups precede descendants, retain sibling stacking and expose inherited visibility/locking", () => {
  const g = {
    ...makeShape({ id: "shape:g", type: "group", opacity: 0, isLocked: true }),
    parentId: "page:p",
  } as TLShape;
  const a = { ...makeShape({ id: "shape:a", type: "image" }), parentId: g.id } as TLShape;
  const b = { ...makeShape({ id: "shape:b", type: "text" }), parentId: g.id } as TLShape;
  const outside = { ...makeShape({ id: "shape:c", type: "geo" }), parentId: "page:p" } as TLShape;
  const rows = buildLayerItems(
    { getCurrentPageShapesSorted: () => [g, a, b, outside], getAssets: () => [] },
    mockT,
  );
  assert.deepEqual(
    rows.map((s) => [s.id, s.depth]),
    [
      [outside.id, 0],
      [g.id, 0],
      [b.id, 1],
      [a.id, 1],
    ],
  );
  assert.equal(rows[2].ancestorHidden, true);
  assert.equal(rows[2].ancestorLocked, true);
});
