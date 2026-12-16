import assert from "node:assert/strict";
import test from "node:test";
import { resolveNodeFlowFilmExportOutput } from "./node-flow-film-export";
import {
  isNodeFlowFilmQuality,
  NODE_FLOW_FILM_ASPECT_RATIOS,
  NODE_FLOW_FILM_QUALITIES,
  resolveNodeFlowFilmAspectRatio,
  resolveNodeFlowFilmOutput,
  resolveNodeFlowFilmSourceOutput,
  snapNodeFlowFilmAspectRatio,
} from "./node-flow-film-quality";

/** Expected frame for every resolution x aspect ratio: short side = preset, long side = ratio. */
const EXPECTED: Record<string, Record<string, [number, number]>> = {
  "1080p": {
    "21:9": [2520, 1080],
    "16:9": [1920, 1080],
    "3:2": [1620, 1080],
    "4:3": [1440, 1080],
    "1:1": [1080, 1080],
    "3:4": [1080, 1440],
    "2:3": [1080, 1620],
    "9:16": [1080, 1920],
  },
  "720p": {
    "21:9": [1680, 720],
    "16:9": [1280, 720],
    "3:2": [1080, 720],
    "4:3": [960, 720],
    "1:1": [720, 720],
    "3:4": [720, 960],
    "2:3": [720, 1080],
    "9:16": [720, 1280],
  },
};

for (const quality of NODE_FLOW_FILM_QUALITIES) {
  for (const ratio of NODE_FLOW_FILM_ASPECT_RATIOS) {
    test(`${quality} ${ratio} exports exactly ${EXPECTED[quality]![ratio]!.join("x")}`, () => {
      const out = resolveNodeFlowFilmOutput(quality, ratio);
      assert.deepEqual([out.width, out.height], EXPECTED[quality]![ratio]);
      assert.equal(out.width % 2, 0);
      assert.equal(out.height % 2, 0);
      assert.equal(Math.min(out.width, out.height), quality === "1080p" ? 1080 : 720);
      assert.ok(out.videoBitrate >= 1_000_000);
      assert.ok(out.videoBitrate <= (quality === "1080p" ? 5_000_000 : 2_500_000));
    });
  }
}

test("16:9 keeps the documented bitrates", () => {
  assert.equal(resolveNodeFlowFilmOutput("1080p", "16:9").videoBitrate, 5_000_000);
  assert.equal(resolveNodeFlowFilmOutput("720p", "16:9").videoBitrate, 2_500_000);
});

test("G5 regression: 720p from 640x360 and 736x400 clips is 1280x720, not 640x360", () => {
  const clips = [
    { width: 736, height: 400, seconds: 1.3 },
    { width: 640, height: 360, seconds: 1.28 },
  ];
  const out = resolveNodeFlowFilmExportOutput("720p", clips);
  assert.deepEqual([out.width, out.height], [1280, 720]);
  const full = resolveNodeFlowFilmExportOutput("1080p", clips);
  assert.deepEqual([full.width, full.height], [1920, 1080]);
});

test("the film ratio is the snapped ratio with the most running time", () => {
  assert.equal(snapNodeFlowFilmAspectRatio(736, 400), "16:9");
  assert.equal(snapNodeFlowFilmAspectRatio(1080, 1920), "9:16");
  assert.equal(snapNodeFlowFilmAspectRatio(0, 400), null);
  // Two short landscape shots lose to one long portrait shot.
  assert.equal(
    resolveNodeFlowFilmAspectRatio([
      { width: 1920, height: 1080, seconds: 2 },
      { width: 1080, height: 1920, seconds: 6 },
      { width: 1280, height: 720, seconds: 2 },
    ]),
    "9:16",
  );
  // A tie keeps the first ratio; unknown sizes are ignored; nothing usable means 16:9.
  assert.equal(
    resolveNodeFlowFilmAspectRatio([
      { width: 1000, height: 1000, seconds: 3 },
      { width: 1920, height: 1080, seconds: 3 },
    ]),
    "1:1",
  );
  assert.equal(resolveNodeFlowFilmAspectRatio([{ width: 0, height: 0, seconds: 9 }]), "16:9");
  assert.equal(resolveNodeFlowFilmAspectRatio([]), "16:9");
});

test("a portrait film exports a portrait frame", () => {
  const out = resolveNodeFlowFilmExportOutput("720p", [
    { width: 720, height: 1280, seconds: 4 },
    { width: 1080, height: 1920, seconds: 4 },
  ]);
  assert.deepEqual([out.width, out.height], [720, 1280]);
});

test("an export without a resolution (single trimmed clip) keeps the source size", () => {
  const out = resolveNodeFlowFilmExportOutput(undefined, [{ width: 640, height: 360, seconds: 2 }]);
  assert.deepEqual([out.width, out.height], [640, 360]);
  const large = resolveNodeFlowFilmSourceOutput(3840, 2160);
  assert.deepEqual([large.width, large.height], [1920, 1080]);
  const unknown = resolveNodeFlowFilmSourceOutput(0, Number.NaN);
  assert.deepEqual([unknown.width, unknown.height], [1280, 720]);
});

test("quality guard", () => {
  assert.equal(isNodeFlowFilmQuality("720p"), true);
  assert.equal(isNodeFlowFilmQuality("4k"), false);
  assert.equal(isNodeFlowFilmQuality(undefined), false);
});
