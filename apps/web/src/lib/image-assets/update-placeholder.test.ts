import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import test from "node:test";
import {
  AssetRecordType,
  createShapeId,
  type Editor,
  type TLImageShape,
  type TLShapePartial,
} from "tldraw";
import { updatePlaceholderWithImage } from "./update-placeholder";

function mockImage(
  t: TestContext,
  width: number,
  height: number,
  load: (image: { onload: () => void }) => void = (image) => image.onload(),
) {
  const previousImage = globalThis.Image;
  globalThis.Image = class {
    width = width;
    height = height;
    onload = () => {};
    set src(_url: string) {
      load(this);
    }
  } as unknown as typeof Image;
  t.after(() => {
    globalThis.Image = previousImage;
  });
}

function placeholder(overrides: Partial<TLImageShape> = {}): TLImageShape {
  return {
    id: "shape:revision",
    type: "image",
    x: 100,
    y: 200,
    rotation: 0,
    props: { assetId: "asset:placeholder", w: 640, h: 640, crop: null },
    meta: { source: "generating", aspectRatio: "1:1" },
    ...overrides,
  } as TLImageShape;
}

function canvas(...initialShapes: TLImageShape[]) {
  const shapes = new Map(initialShapes.map((shape) => [shape.id, shape]));
  const assets: Parameters<Editor["createAssets"]>[0][number][] = [];
  const updates: TLShapePartial<TLImageShape>[] = [];
  const editor = {
    getShape: (id: TLImageShape["id"]) => shapes.get(id),
    createAssets: (created: typeof assets) => assets.push(...created),
    updateShape: (update: TLShapePartial<TLImageShape>) => {
      updates.push(update);
      const current = shapes.get(update.id);
      if (current) {
        shapes.set(update.id, {
          ...current,
          ...update,
          props: { ...current.props, ...update.props },
        });
      }
    },
  } as unknown as Editor;
  return { editor, shapes, assets, updates };
}

test("materializing a revision retains provenance and original bytes without changing its source", async (t) => {
  mockImage(t, 2048, 1024);
  const original = placeholder({ id: createShapeId("original"), meta: { source: "uploaded" } });
  const revision = placeholder({
    meta: { source: "generating", supersedesShapeIds: [original.id], aspectRatio: "1:1" },
  });
  const { editor, shapes, assets, updates } = canvas(original, revision);
  await updatePlaceholderWithImage(editor, "shape:revision", "https://img.berryon.art/new.png");
  assert.deepEqual(
    updates.map((update) => update.id),
    ["shape:revision"],
  );
  assert.equal(shapes.get(original.id), original);
  const result = shapes.get(revision.id);
  assert.deepEqual(result?.meta.supersedesShapeIds, [original.id]);
  assert.equal(result?.meta.source, "ai-generated");
  assert.equal(result?.meta.originalWidth, 2048);
  assert.equal(result?.meta.originalHeight, 1024);
  assert.ok(assets[0].type === "image");
  assert.equal(assets[0].props.src, "https://img.berryon.art/new.png");
  assert.equal(assets[0].props.w, 2048);
  assert.equal(assets[0].props.h, 1024);
  assert.deepEqual(
    { x: result?.x, y: result?.y, w: result?.props.w, h: result?.props.h },
    { x: 100, y: 360, w: 640, h: 320 },
  );
});

test("auto generation uses actual portrait aspect while retaining old and custom longest edges", async (t) => {
  mockImage(t, 900, 1800);
  for (const edge of [320, 480, 640]) {
    const shape = placeholder({ meta: { source: "generating", aspectRatio: "auto" } });
    shape.props.w = edge;
    shape.props.h = edge;
    const { editor, shapes } = canvas(shape);
    await updatePlaceholderWithImage(editor, shape.id, "https://img.berryon.art/portrait.png");
    const result = shapes.get(shape.id);
    assert.equal(result?.props.w, edge / 2);
    assert.equal(result?.props.h, edge);
    assert.equal(result?.x, shape.x + edge / 4);
    assert.equal(result?.y, shape.y);
    assert.equal(result?.meta.aspectRatio, "auto");
  }
});

test("completion retains inpaint bounds and explicit crop constraints", async (t) => {
  mockImage(t, 2048, 1024);
  const inpaint = placeholder({ meta: { source: "generating", modelId: "inpaint" } });
  const cropped = placeholder();
  cropped.props.crop = { topLeft: { x: 0.25, y: 0 }, bottomRight: { x: 0.75, y: 1 } };
  for (const shape of [inpaint, cropped]) {
    const { editor, shapes } = canvas(shape);
    await updatePlaceholderWithImage(editor, shape.id, "https://img.berryon.art/new.png");
    const result = shapes.get(shape.id);
    assert.equal(result?.x, shape.x);
    assert.equal(result?.y, shape.y);
    assert.equal(result?.props.w, shape.props.w);
    assert.equal(result?.props.h, shape.props.h);
    assert.deepEqual(result?.props.crop, shape.props.crop);
  }
});

test("completion uses the latest frame and metadata after asynchronous image loading", async (t) => {
  let finishLoad = () => {};
  mockImage(t, 2048, 1024, (image) => {
    finishLoad = () => image.onload();
  });
  const shape = placeholder();
  const { editor, shapes } = canvas(shape);
  const pending = updatePlaceholderWithImage(editor, shape.id, "https://img.berryon.art/new.png");
  shapes.set(shape.id, {
    ...shape,
    x: 500,
    y: 600,
    props: { ...shape.props, w: 480, h: 480 },
    meta: { ...shape.meta, name: "Renamed while loading" },
  });
  finishLoad();
  await pending;
  const result = shapes.get(shape.id);
  assert.equal(result?.x, 500);
  assert.equal(result?.y, 720);
  assert.equal(result?.props.w, 480);
  assert.equal(result?.props.h, 240);
  assert.equal(result?.meta.name, "Renamed while loading");
});

test("late loads do not materialize deleted shapes, newer assets, or newer task bindings", async (t) => {
  let finishLoad = () => {};
  mockImage(t, 2048, 1024, (image) => {
    finishLoad = () => image.onload();
  });
  for (const change of ["delete", "asset", "task"]) {
    const shape = placeholder();
    const { editor, shapes, assets, updates } = canvas(shape);
    const pending = updatePlaceholderWithImage(editor, shape.id, "https://img.berryon.art/new.png");
    if (change === "delete") shapes.delete(shape.id);
    if (change === "asset") {
      shapes.set(shape.id, {
        ...shape,
        props: { ...shape.props, assetId: AssetRecordType.createId("newer") },
      });
    }
    if (change === "task") shapes.set(shape.id, { ...shape, meta: { taskId: "newer-task" } });
    finishLoad();
    await pending;
    assert.equal(assets.length, 0);
    assert.equal(updates.length, 0);
  }
});
