import assert from "node:assert/strict";
import test from "node:test";
import { getNextPlaceholderDraftState, getResizedPlaceholderFrame } from "./placeholder-layout";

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
