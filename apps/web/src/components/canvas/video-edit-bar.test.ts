import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const canvasDir = import.meta.dirname;
const webSrc = resolve(canvasDir, "../..");

function read(relativePath: string) {
  return readFileSync(resolve(webSrc, relativePath), "utf8");
}

test("video edit bar integration is wired through selection, store, and floating bar", () => {
  const videoEditBarPath = resolve(canvasDir, "video-edit-bar.tsx");
  assert.equal(existsSync(videoEditBarPath), true);

  const selection = read("hooks/use-selection-state.ts");
  assert.match(selection, /interface SelectedVideo[\s\S]*src:\s*string/);
  assert.match(selection, /type:\s*"single-video"[\s\S]*video:\s*SelectedVideo/);
  assert.match(selection, /asset\.type === "video"[\s\S]*asset\.props\.src/);

  const store = read("stores/use-generation-task-store.ts");
  assert.match(store, /submitVideoEditTask/);
  const submissions = read("lib/generation-task-submissions.ts");
  assert.match(submissions, /\["ai-images"\]\["edit-video"\]\.\$post/);

  const floatingBar = read("components/canvas/floating-action-bar.tsx");
  assert.match(floatingBar, /<VideoEditBar/);
});

test("video edit bar caps reference images and validates source duration", () => {
  const videoEditBar = read("components/canvas/video-edit-bar.tsx");
  assert.match(videoEditBar, /quoteVideoEditCredits/);
  assert.match(videoEditBar, /maxRefs=\{5\}/);
  assert.match(videoEditBar, /durationUnsupported/);
  assert.match(videoEditBar, /model\.supportedResolutions\?\.includes\(option\.value\)/);
  assert.match(videoEditBar, /requestCanvasSave/);
});

test("resolved video placeholders preserve editable video metadata", () => {
  const updatePlaceholder = read("lib/image-assets/update-placeholder.ts");
  assert.match(updatePlaceholder, /duration:\s*currentMeta\.duration/);
  assert.match(updatePlaceholder, /resolution:\s*currentMeta\.resolution/);
  assert.match(updatePlaceholder, /sourceVideoUrl:\s*currentMeta\.sourceVideoUrl/);
  assert.match(
    updatePlaceholder,
    /originalWidth:\s*metaOverride\?\.originalWidth \?\? currentMeta\.originalWidth \?\? w/,
  );
  assert.match(
    updatePlaceholder,
    /originalHeight:\s*metaOverride\?\.originalHeight \?\? currentMeta\.originalHeight \?\? h/,
  );
});

test("info popover includes requested video resolution in the existing resolution row", () => {
  const infoPopover = read("components/canvas/toolbar-info-popover.tsx");
  assert.match(infoPopover, /formatResolutionValue/);
  assert.match(infoPopover, /if \(!meta\.originalWidth \|\| !meta\.originalHeight\)/);
  assert.doesNotMatch(infoPopover, /return meta\.resolution/);
});
