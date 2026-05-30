import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const mediaLabelSource = readFileSync(resolve(import.meta.dirname, "./media-label.tsx"), "utf8");
const imageShapeSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/image-shape-util.tsx"),
  "utf8",
);
const videoShapeSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/video-shape-util.tsx"),
  "utf8",
);

test("media label accepts a formal model display name", () => {
  assert.match(mediaLabelSource, /modelId\?: string \| null/);
  assert.match(mediaLabelSource, /modelName\?: string \| null/);
  assert.match(mediaLabelSource, /getModelDisplayName\(normalizedModelId\)/);
});

test("media label keeps model information on the right at the same zoom scale", () => {
  assert.match(mediaLabelSource, /justify-between/);
  assert.match(mediaLabelSource, /style=\{\{ fontSize: `\$\{fontSize\}px`/);
  assert.match(mediaLabelSource, /zIndex: 2/);
  assert.match(mediaLabelSource, /backdropFilter/);
});

test("media label renders model information as a compact badge with an icon", () => {
  assert.match(mediaLabelSource, /getModelIcon/);
  assert.match(mediaLabelSource, /ModelIcon/);
  assert.match(mediaLabelSource, /modelIconSize = 10 \* inverseZoom/);
  assert.match(mediaLabelSource, /aria-hidden="true"/);
  assert.match(
    mediaLabelSource,
    /border: modelLabel \? "1px solid hsl\(var\(--border\) \/ 0\.32\)"/,
  );
  assert.doesNotMatch(mediaLabelSource, /boxShadow/);
});

test("image and video shapes pass model metadata into the media label", () => {
  assert.match(imageShapeSource, /modelId=\{meta\?\.modelId\}/);
  assert.match(imageShapeSource, /modelName=\{meta\?\.modelName\}/);
  assert.match(videoShapeSource, /modelId=\{meta\?\.modelId\}/);
  assert.match(videoShapeSource, /modelName=\{meta\?\.modelName\}/);
});
