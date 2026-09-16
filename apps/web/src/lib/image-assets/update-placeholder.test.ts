import assert from "node:assert/strict";
import test from "node:test";
import type { Editor } from "tldraw";
import { updatePlaceholderWithImage } from "./update-placeholder";

test("materializing a revision retains provenance without changing its source", async (t) => {
  const previousImage = globalThis.Image;
  globalThis.Image = class {
    width = 512;
    height = 512;
    onload = () => {};
    set src(_url: string) {
      this.onload();
    }
  } as unknown as typeof Image;
  t.after(() => {
    globalThis.Image = previousImage;
  });
  const original = {
    id: "shape:original",
    type: "image",
    props: { assetId: "asset:original" },
    meta: { source: "upload" },
  };
  const shapes = new Map<string, Omit<typeof original, "meta"> & { meta: Record<string, unknown> }>(
    [
      [original.id, original],
      [
        "shape:revision",
        {
          id: "shape:revision",
          type: "image",
          props: { assetId: "asset:placeholder" },
          meta: { source: "generating", supersedesShapeIds: ["shape:original"] },
        },
      ],
    ],
  );
  const updates: string[] = [];
  const editor = {
    getShape: (id: string) => shapes.get(id),
    createAssets: () => {},
    updateShape: (update: typeof original) => {
      updates.push(update.id);
      shapes.set(update.id, update);
    },
  } as unknown as Editor;

  await updatePlaceholderWithImage(editor, "shape:revision", "https://img.berryon.art/new.png");
  assert.deepEqual(updates, ["shape:revision"]);
  assert.equal(shapes.get(original.id), original);
  assert.deepEqual(shapes.get("shape:revision")?.meta.supersedesShapeIds, ["shape:original"]);
  assert.equal(shapes.get("shape:revision")?.meta.source, "ai-generated");
});
