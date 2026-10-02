import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { spriteSheetExample as example } from "../data/sprite-sheet-example";
import {
  type CropOptions,
  calculateCropBox,
  calculateSpriteSheetLayout,
  createFaviconSet,
  loadBrowserImageFiles,
  splitImage,
} from "./browser-image-tools";
import { marketingAssets } from "./marketing-assets";

test("crop boxes use every anchor for portrait and landscape sources", () => {
  const anchors: CropOptions["position"][] = ["center", "top", "bottom", "left", "right"];
  const portraitY = [300, 0, 600, 300, 300];
  const landscapeX = [211, 211, 211, 0, 422];
  for (const [index, position] of anchors.entries()) {
    assert.deepEqual(calculateCropBox(1200, 1800, { aspectRatio: 1, position }), {
      x: 0,
      y: portraitY[index],
      width: 1200,
      height: 1200,
    });
    assert.deepEqual(calculateCropBox(1200, 778, { aspectRatio: 1, position }), {
      x: landscapeX[index],
      y: 0,
      width: 778,
      height: 778,
    });
    assert.deepEqual(calculateCropBox(1201, 779, { aspectRatio: null, position }), {
      x: 0,
      y: 0,
      width: 1201,
      height: 779,
    });
  }
  assert.deepEqual(calculateCropBox(1200, 778, { aspectRatio: 0.8, position: "right" }), {
    x: 578,
    y: 0,
    width: 622,
    height: 778,
  });
  assert.deepEqual(calculateCropBox(1201, 1800, { aspectRatio: 1, position: "center" }), {
    x: 0,
    y: 300,
    width: 1201,
    height: 1201,
  });
  assert.deepEqual(calculateCropBox(1200, 779, { aspectRatio: 0.8, position: "center" }), {
    x: 289,
    y: 0,
    width: 623,
    height: 779,
  });
});

test("a failed image load releases successfully decoded files too", async (t) => {
  const revoked: string[] = [];
  t.mock.method(URL, "createObjectURL", (file: File) => `blob:${file.name}`);
  t.mock.method(URL, "revokeObjectURL", (url: string) => revoked.push(url));
  const imageDescriptor = Object.getOwnPropertyDescriptor(globalThis, "Image");
  Object.defineProperty(globalThis, "Image", {
    configurable: true,
    value: class {
      naturalWidth = 1;
      naturalHeight = 1;
      onload = () => {};
      onerror = () => {};
      set src(url: string) {
        queueMicrotask(() => (url === "blob:bad.png" ? this.onerror() : this.onload()));
      }
    },
  });
  t.after(() => {
    if (imageDescriptor) Object.defineProperty(globalThis, "Image", imageDescriptor);
    else Reflect.deleteProperty(globalThis, "Image");
  });
  await assert.rejects(
    loadBrowserImageFiles([
      new File(["good"], "good.png", { type: "image/png" }),
      new File(["bad"], "bad.png", { type: "image/png" }),
    ]),
    /IMAGE_LOAD_FAILED/,
  );
  assert.deepEqual(revoked.sort(), ["blob:bad.png", "blob:good.png"]);
});

test("split and favicon exports release partial results when the next render fails", async (t) => {
  const revoked: string[] = [];
  let renders = 0;
  t.mock.method(URL, "createObjectURL", () => "blob:first-output");
  t.mock.method(URL, "revokeObjectURL", (url: string) => revoked.push(url));
  const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        getContext: () => ({ drawImage() {} }),
        toBlob: (callback: BlobCallback) => {
          renders += 1;
          callback(renders === 2 ? null : new Blob(["image"], { type: "image/png" }));
        },
      }),
    },
  });
  t.after(() => {
    if (documentDescriptor) Object.defineProperty(globalThis, "document", documentDescriptor);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const input = {
    id: "source",
    file: new File(["source"], "source.png", { type: "image/png" }),
    image: {} as HTMLImageElement,
    objectUrl: "blob:source",
    width: 4,
    height: 4,
  };
  for (const exportImages of [
    () =>
      splitImage(input, { mode: "height", targetHeight: 2, rows: 2, columns: 1 }, "image/png", 1),
    () => createFaviconSet(input),
  ]) {
    renders = 0;
    revoked.length = 0;
    await assert.rejects(exportImages(), /IMAGE_EXPORT_FAILED/);
    assert.equal(renders, 2);
    assert.deepEqual(revoked, ["blob:first-output"]);
  }
});

test("calculates a padded sprite grid for mixed frame sizes", () => {
  const plan = calculateSpriteSheetLayout(
    [
      { width: 16, height: 20 },
      { width: 20, height: 16 },
      { width: 12, height: 12 },
    ],
    { columns: 2, layout: "grid", padding: 2 },
  );

  assert.deepEqual(
    {
      cell: [plan.cellWidth, plan.cellHeight],
      grid: [plan.columns, plan.rows],
      size: [plan.width, plan.height],
      frames: plan.frames,
    },
    {
      cell: [20, 20],
      grid: [2, 2],
      size: [42, 42],
      frames: [
        { x: 2, y: 0, width: 16, height: 20 },
        { x: 22, y: 2, width: 20, height: 16 },
        { x: 4, y: 26, width: 12, height: 12 },
      ],
    },
  );
});

test("rejects sprite layouts above the browser memory budget", () => {
  assert.throws(
    () =>
      calculateSpriteSheetLayout(
        Array.from({ length: 16 }, () => ({ width: 4096, height: 4096 })),
        { columns: 4, layout: "grid", padding: 0 },
      ),
    /SPRITE_SHEET_TOO_LARGE/,
  );
});

test("walk-cycle example matches its Phaser grid import recipe", () => {
  const plan = calculateSpriteSheetLayout(
    example.frames.map(() => ({ width: example.size, height: example.size })),
    { columns: example.columns, padding: example.padding, layout: "grid" },
  );
  assert.equal(example.frames.length, 8);
  assert.equal(new Set(example.frames).size, 8);
  for (const path of example.frames) {
    const asset = marketingAssets[path];
    assert.ok(asset?.url.startsWith("https://img.berryon.art/"));
    assert.equal(asset.width, example.size);
    assert.equal(asset.height, example.size);
    assert.ok(asset.bytes < 200_000);
  }
  assert.equal(marketingAssets[example.grid]?.width, 1024);
  assert.equal(marketingAssets[example.strip]?.width, 2048);
  assert.deepEqual([plan.width, plan.height], [1024, 512]);
  for (const [index, frame] of plan.frames.entries()) {
    assert.deepEqual(frame, {
      x: (index % 4) * 256,
      y: Math.floor(index / 4) * 256,
      width: 256,
      height: 256,
    });
  }
  const recipe = runInNewContext(`${example.code}; ({ preload, create });`);
  let loaded = false;
  let played = false;
  recipe.preload.call({
    load: {
      spritesheet: (key: string, path: string, config: Record<string, number>) => {
        assert.equal(key, "robot");
        assert.equal(path, "assets/berryon-sprite-sheet.png");
        assert.deepEqual(
          { ...config },
          {
            frameWidth: plan.cellWidth,
            frameHeight: plan.cellHeight,
            margin: 0,
            spacing: plan.padding,
          },
        );
        loaded = true;
      },
    },
  });
  recipe.create.call({
    anims: {
      generateFrameNumbers: (_key: string, range: { start: number; end: number }) => {
        assert.deepEqual({ ...range }, { start: 0, end: example.frames.length - 1 });
        return plan.frames;
      },
      create: (config: { frameRate: number; repeat: number }) => {
        assert.equal(config.frameRate, example.fps);
        assert.equal(config.repeat, -1);
      },
    },
    add: {
      sprite: () => ({
        play: (key: string) => {
          assert.equal(key, "walk");
          played = true;
        },
      }),
    },
  });
  assert.ok(loaded && played);
});
