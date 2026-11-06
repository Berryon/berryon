import assert from "node:assert/strict";
import test from "node:test";
import { getPlaceholderDimensions, getVideoPlaceholderDimensions } from "./image-assets-helpers";
import {
  getNextPlaceholderDraftState,
  getPlaceholderSize,
  getResizedPlaceholderFrame,
  getResizedResultFrame,
} from "./placeholder-layout";

test("new images and videos default to 640 units with their real aspect ratio", () => {
  assert.deepEqual(getPlaceholderSize("16:9", "image"), { w: 640, h: 360 });
  assert.deepEqual(getPlaceholderDimensions("auto"), { width: 640, height: 640 });
  assert.deepEqual(getVideoPlaceholderDimensions("16:9"), { width: 640, height: 360 });
  assert.deepEqual(getPlaceholderSize("9:16", "video"), { w: 360, h: 640 });
  assert.deepEqual(getVideoPlaceholderDimensions("1:1"), { width: 640, height: 640 });
  assert.deepEqual(getVideoPlaceholderDimensions("auto"), { width: 640, height: 360 });
  assert.deepEqual(getPlaceholderDimensions("4:3", 480), { width: 480, height: 360 });
  assert.deepEqual(getVideoPlaceholderDimensions("9:16", 480), { width: 270, height: 480 });
  assert.deepEqual(getPlaceholderSize("10000:1", "image"), { w: 640, h: 1 });
  assert.deepEqual(getPlaceholderSize("1:10000", "image"), { w: 1, h: 640 });
});

test("finished video results adopt the real aspect ratio and keep the frame center", () => {
  assert.deepEqual(
    getResizedResultFrame({ x: 0, y: 0, w: 640, h: 360 }, { width: 720, height: 1280 }, "video"),
    { x: 140, y: -140, w: 360, h: 640 },
  );
  assert.deepEqual(
    getResizedResultFrame({ x: 0, y: 0, w: 360, h: 640 }, { width: 1920, height: 1080 }, "video"),
    { x: -140, y: 140, w: 640, h: 360 },
  );
});

test("resizing preserves exact center for fractional coordinates and rotated frames", () => {
  assert.deepEqual(
    getResizedPlaceholderFrame(
      { x: 0.25, y: 0.5, w: 640, h: 640 },
      { aspectRatio: "3:2", mediaType: "image", baseSize: 640 },
    ),
    { x: 0.25, y: 107, w: 640, h: 427 },
  );
  const rotated = getResizedPlaceholderFrame(
    { x: 100, y: 200, w: 640, h: 640, rotation: Math.PI / 2 },
    { aspectRatio: "2:1", mediaType: "image", baseSize: 640 },
  );
  assert.ok(Math.abs(rotated.x + 60) < 1e-9);
  assert.ok(Math.abs(rotated.y - 200) < 1e-9);
});

test("getResizedPlaceholderFrame recalculates image placeholder size and keeps center fixed", () => {
  const next = getResizedPlaceholderFrame(
    { x: 70, y: 40, w: 180, h: 320 },
    { aspectRatio: "16:9", mediaType: "image", baseSize: 320 },
  );

  assert.deepEqual(next, {
    x: 0,
    y: 110,
    w: 320,
    h: 180,
  });
});

test("getResizedPlaceholderFrame uses video placeholder sizing rules", () => {
  const next = getResizedPlaceholderFrame(
    { x: 0, y: 70, w: 320, h: 180 },
    { aspectRatio: "9:16", mediaType: "video", baseSize: 320 },
  );

  assert.deepEqual(next, {
    x: 70,
    y: 0,
    w: 180,
    h: 320,
  });
});

test("getNextPlaceholderDraftState updates aspect ratio metadata with resized frame", () => {
  const next = getNextPlaceholderDraftState(
    {
      frame: { x: 70, y: 40, w: 180, h: 320 },
      meta: { aspectRatio: "9:16", mediaType: "image", source: "draft" },
    },
    {
      aspectRatio: "16:9",
      mediaType: "image",
      baseSize: 320,
    },
  );

  assert.deepEqual(next, {
    frame: { x: 0, y: 110, w: 320, h: 180 },
    meta: { aspectRatio: "16:9", mediaType: "image", source: "draft" },
  });
});

test("getNextPlaceholderDraftState preserves explicit requested dimensions for custom image sizes", () => {
  const next = getNextPlaceholderDraftState(
    {
      frame: { x: 0, y: 0, w: 320, h: 320 },
      meta: { aspectRatio: "1:1", mediaType: "image", source: "draft" },
    },
    {
      aspectRatio: "1536:1280",
      mediaType: "image",
      baseSize: 320,
      requestedWidth: 1536,
      requestedHeight: 1280,
    },
  );

  assert.deepEqual(next.meta, {
    aspectRatio: "1536:1280",
    mediaType: "image",
    requestedWidth: 1536,
    requestedHeight: 1280,
    source: "draft",
  });
});

test("getNextPlaceholderDraftState clears requested dimensions for auto size", () => {
  const next = getNextPlaceholderDraftState(
    {
      frame: { x: 0, y: 0, w: 320, h: 320 },
      meta: {
        aspectRatio: "1536:1280",
        mediaType: "image",
        requestedWidth: 1536,
        requestedHeight: 1280,
        source: "draft",
      },
    },
    {
      aspectRatio: "auto",
      mediaType: "image",
      baseSize: 320,
    },
  );

  assert.deepEqual(next.meta, {
    aspectRatio: "auto",
    mediaType: "image",
    source: "draft",
  });
});
