import assert from "node:assert/strict";
import test from "node:test";
import { nodeFlowVideoThumbnailUrl } from "./node-flow-video-thumbnail.ts";

test("appends a cover fragment to an absolute video URL", () => {
  assert.equal(
    nodeFlowVideoThumbnailUrl("https://img.berryon.art/p/a/videos/one.mp4"),
    "https://img.berryon.art/p/a/videos/one.mp4#t=0.1",
  );
});

test("keeps a query string while adding the fragment", () => {
  assert.equal(
    nodeFlowVideoThumbnailUrl("https://img.berryon.art/v.mp4?token=abc"),
    "https://img.berryon.art/v.mp4?token=abc#t=0.1",
  );
});

test("preserves an existing fragment", () => {
  assert.equal(
    nodeFlowVideoThumbnailUrl("https://img.berryon.art/v.mp4#t=3"),
    "https://img.berryon.art/v.mp4#t=3",
  );
});

test("handles relative paths and empty input", () => {
  assert.equal(nodeFlowVideoThumbnailUrl("/media/v.mp4"), "/media/v.mp4#t=0.1");
  assert.equal(nodeFlowVideoThumbnailUrl(""), "");
});

test("fills an empty fragment but keeps a real one", () => {
  assert.equal(
    nodeFlowVideoThumbnailUrl("https://img.berryon.art/v.mp4#"),
    "https://img.berryon.art/v.mp4#t=0.1",
  );
  assert.equal(
    nodeFlowVideoThumbnailUrl("https://img.berryon.art/v.mp4#t=5"),
    "https://img.berryon.art/v.mp4#t=5",
  );
});
