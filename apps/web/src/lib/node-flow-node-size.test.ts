import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowNode } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow.ts";
import {
  fitNodeFlowFormat,
  getNodeFlowNodeSize,
  getNodeFlowTextSize,
} from "./node-flow-node-size.ts";

const origin = { x: 0, y: 0 };
const video = (aspectRatio: "9:16" | "16:9" | "auto"): NodeFlowNode["draft"]["video"] => ({
  model: "muse-video-2",
  mode: "first-frame",
  duration: 5,
  aspectRatio,
});
const media = (width: number, height: number) => ({
  id: "media",
  url: "https://img.berryon.ai/media",
  width,
  height,
});

test("an empty frame has the shape of its format and keeps it when the result arrives", () => {
  const clip = createNodeFlowNode("video", origin, { video: video("9:16") });
  assert.deepEqual(getNodeFlowNodeSize(clip), { width: 250, height: 444 });
  assert.deepEqual(getNodeFlowNodeSize({ ...clip, media: media(720, 1280) }), {
    width: 250,
    height: 444,
  });
  assert.deepEqual(getNodeFlowNodeSize(createNodeFlowNode("video", origin)), {
    width: 444,
    height: 250,
  });
  assert.deepEqual(getNodeFlowNodeSize(createNodeFlowNode("image", origin)), {
    width: 250,
    height: 250,
  });
});

test("a saved size wins, and a clip never gets bars inside it", () => {
  const size = { width: 600, height: 400 };
  const blank = createNodeFlowNode("video", origin, { size });
  assert.deepEqual(getNodeFlowNodeSize(blank), size);
  const portrait = { ...blank, media: media(720, 1280), userResized: true };
  assert.deepEqual(getNodeFlowNodeSize(portrait), { width: 225, height: 400 });
  assert.deepEqual(portrait.size, size);
});

test("extreme panoramas stay on the canvas", () => {
  const wide = createNodeFlowNode("image", origin, { media: media(8000, 1000) });
  assert.deepEqual(getNodeFlowNodeSize(wide), { width: 1000, height: 125 });
  const sliver = createNodeFlowNode("image", origin, { media: media(1, 1_000_000) });
  assert.deepEqual(getNodeFlowNodeSize(sliver), { width: 1, height: 1000 });
});

test("a new format reshapes an empty frame but not finished media or a resized frame", () => {
  const empty = createNodeFlowNode("video", origin, {
    video: video("9:16"),
    size: { width: 250, height: 444 },
  });
  const wide = { ...empty, draft: { ...empty.draft, video: video("16:9") } };
  assert.deepEqual(getNodeFlowNodeSize(fitNodeFlowFormat(wide)), { width: 444, height: 250 });
  const resized = { ...wide, userResized: true };
  assert.equal(fitNodeFlowFormat(resized), resized);
  const done = { ...wide, media: media(720, 1280) };
  assert.equal(fitNodeFlowFormat(done), done);
});

test("a text card grows with its text up to a limit", () => {
  assert.deepEqual(getNodeFlowTextSize("Short note"), { width: 330, height: 165 });
  const brief = getNodeFlowTextSize("清晨的小咖啡店，木质吧台。\n".repeat(9));
  assert.ok(brief.height > 165 && brief.height < 450);
  assert.equal(getNodeFlowTextSize("line\n".repeat(200)).height, 450);
});
