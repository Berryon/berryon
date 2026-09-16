import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { spriteSheetExample as example } from "../data/sprite-sheet-example";
import { calculateSpriteSheetLayout } from "./browser-image-tools";
import { marketingAssets } from "./marketing-assets";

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
