import assert from "node:assert/strict";
import test from "node:test";
import {
  isNodeFlowFilmQuality,
  NODE_FLOW_FILM_DEFAULT_QUALITY,
  resolveNodeFlowFilmOutput,
} from "./node-flow-film-quality";

test("1080p keeps a 1920x1080 source and uses 5 Mbps", () => {
  assert.deepEqual(resolveNodeFlowFilmOutput("1080p", 1920, 1080), {
    width: 1920,
    height: 1080,
    videoBitrate: 5_000_000,
  });
});

test("720p downscales a 1080p source and roughly halves the bitrate", () => {
  assert.deepEqual(resolveNodeFlowFilmOutput("720p", 1920, 1080), {
    width: 1280,
    height: 720,
    videoBitrate: 2_500_000,
  });
});

test("a 4K source is scaled down to the preset short side", () => {
  const out = resolveNodeFlowFilmOutput("1080p", 3840, 2160);
  assert.equal(out.width, 1920);
  assert.equal(out.height, 1080);
});

test("portrait sources scale by their short side and dimensions stay even", () => {
  const out = resolveNodeFlowFilmOutput("1080p", 1440, 2560);
  assert.equal(out.width, 1080);
  assert.equal(out.height % 2, 0);
  assert.ok(out.height > 1900 && out.height <= 1920);
});

test("sources below the preset are never upscaled and get a proportionally lower bitrate", () => {
  const out = resolveNodeFlowFilmOutput("1080p", 1280, 720);
  assert.equal(out.width, 1280);
  assert.equal(out.height, 720);
  assert.ok(out.videoBitrate < 5_000_000 && out.videoBitrate >= 1_000_000);
});

test("invalid dimensions fall back to 720p-sized output and quality guard works", () => {
  const out = resolveNodeFlowFilmOutput(NODE_FLOW_FILM_DEFAULT_QUALITY, 0, Number.NaN);
  assert.equal(out.width, 1280);
  assert.equal(out.height, 720);
  assert.equal(isNodeFlowFilmQuality("720p"), true);
  assert.equal(isNodeFlowFilmQuality("4k"), false);
});
