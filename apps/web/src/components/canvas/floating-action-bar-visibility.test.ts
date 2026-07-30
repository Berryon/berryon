import assert from "node:assert/strict";
import test from "node:test";
import type { SelectionState } from "@/hooks/use-selection-state";
import { shouldShowFloatingActionBar, shouldShowVideoEditBar } from "./floating-action-bar-utils";

const image: SelectionState = {
  type: "single-image",
  shapeId: "image-1",
  image: { id: "asset-1", src: "https://example.com/image.png" },
};
const images: SelectionState = {
  type: "multi-image",
  count: 2,
  images: [
    { id: "asset-1", src: "https://example.com/1.png" },
    { id: "asset-2", src: "https://example.com/2.png" },
  ],
};
const draft: SelectionState = {
  type: "single-placeholder",
  shapeId: "draft-1",
  mediaType: "image",
  meta: { source: "draft" },
};
const generating: SelectionState = {
  ...draft,
  shapeId: "task-1",
  meta: { source: "generating" },
};
const video: SelectionState = {
  type: "single-video",
  shapeId: "video-1",
  video: {
    id: "video-1",
    src: "https://example.com/video.mp4",
    width: 1280,
    height: 720,
  },
};

test("canvas prompt bars require an explicit local workflow", () => {
  assert.deepEqual(
    [
      shouldShowFloatingActionBar(image, false, "normal", false),
      shouldShowFloatingActionBar(images, false, "normal", false),
      shouldShowFloatingActionBar(generating, false, "normal", false),
      shouldShowFloatingActionBar(draft, false, "normal", false),
      shouldShowFloatingActionBar(image, false, "normal", true),
      shouldShowFloatingActionBar(image, false, "inpaint", false),
      shouldShowFloatingActionBar(image, true, "inpaint", false),
      shouldShowVideoEditBar(video, false, "normal", null),
      shouldShowVideoEditBar(video, false, "normal", "video-1"),
      shouldShowVideoEditBar(video, true, "normal", "video-1"),
    ],
    [false, false, false, true, true, true, false, false, true, false],
  );
});
