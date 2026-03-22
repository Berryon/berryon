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
