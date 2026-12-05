import assert from "node:assert/strict";
import test from "node:test";
import {
  buildNodeFlowSubtitleLines,
  findNodeFlowFilmAvcConfig,
  getNodeFlowFilmFileName,
  getNodeFlowFilmPlanSeconds,
  getNodeFlowMusicDuckLevel,
  resolveNodeFlowFilmTrim,
} from "./node-flow-film-export.ts";
import { NODE_FLOW_MUSIC_DEFAULTS, type NodeFlowTimelinePlan } from "./node-flow-timeline.ts";

function plan(shots: Partial<NodeFlowTimelinePlan["shots"][number]>[]): NodeFlowTimelinePlan {
  return {
    transition: "cut",
    totalSeconds: 0,
    audio: { ...NODE_FLOW_MUSIC_DEFAULTS },
    shots: shots.map((shot, index) => ({
      nodeId: `shot-${index}`,
      title: `Shot ${index}`,
      mediaUrl: "https://cdn.example.com/clip.mp4",
      sourceDuration: 5,
      trimStart: 0,
      trimEnd: 5,
      duration: 5,
      status: "succeeded",
      narration: "",
      voiceoverUrl: null,
      voiceoverName: null,
      shotSize: null,
      dialogue: "",
      ...shot,
    })),
  };
}

test("trim resolves against the real clip duration and keeps a minimum shot", () => {
  assert.deepEqual(resolveNodeFlowFilmTrim(0, 5, 5.06195), { start: 0, end: 5, duration: 5 });
  assert.deepEqual(resolveNodeFlowFilmTrim(1, 9, 5), { start: 1, end: 5, duration: 4 });
  const clamped = resolveNodeFlowFilmTrim(6, 9, 5);
  assert.equal(clamped.start, 5);
  assert.ok(Math.abs(clamped.end - 5.2) < 1e-9);
  assert.ok(Math.abs(clamped.duration - 0.2) < 1e-9);
  assert.deepEqual(resolveNodeFlowFilmTrim(-2, 3, 5), { start: 0, end: 3, duration: 3 });
});

test("plan seconds sum the trimmed durations", () => {
  assert.equal(getNodeFlowFilmPlanSeconds(plan([{}, { trimStart: 1, trimEnd: 4 }])), 8);
  assert.equal(getNodeFlowFilmPlanSeconds(plan([])), 0);
});

test("export file name carries the rounded duration and extension", () => {
  assert.equal(
    getNodeFlowFilmFileName(plan([{}, {}]), "video/webm;codecs=vp9,opus"),
    "berryon-film-10s.webm",
  );
  assert.equal(getNodeFlowFilmFileName(plan([{}]), "video/mp4"), "berryon-film-5s.mp4");
});

test("AVC export probes the lowest qualifying level first and keeps source dimensions", async (t) => {
  const cases = [
    [1280, 720, "1f"],
    [1920, 1080, "28"],
    [2048, 1080, "2a"],
    [2544, 1456, "32"],
    [3840, 2160, "33"],
    [4096, 2160, "34"],
  ] as const;
  const encoder = {
    isConfigSupported: t.mock.fn(async (config: VideoEncoderConfig) => ({
      supported: true,
      config,
    })),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "VideoEncoder");
  Object.defineProperty(globalThis, "VideoEncoder", { configurable: true, value: encoder });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "VideoEncoder", previous);
    else Reflect.deleteProperty(globalThis, "VideoEncoder");
  });

  for (const [width, height, level] of cases) {
    assert.deepEqual(await findNodeFlowFilmAvcConfig(width, height), {
      codec: `avc1.4200${level}`,
      width,
      height,
      bitrate: 5_000_000,
      framerate: 30,
      avc: { format: "avc" },
    });
  }
  assert.equal(encoder.isConfigSupported.mock.callCount(), cases.length);

  encoder.isConfigSupported.mock.resetCalls();
  encoder.isConfigSupported.mock.mockImplementation(async (config) => ({
    supported: config.codec === "avc1.420033",
    config,
  }));
  assert.equal((await findNodeFlowFilmAvcConfig(2544, 1456))?.codec, "avc1.420033");
  assert.deepEqual(
    encoder.isConfigSupported.mock.calls.map(({ arguments: [config] }) => config.codec),
    ["avc1.420032", "avc1.420033"],
  );
  assert.equal(await findNodeFlowFilmAvcConfig(4096, 2160), null);
});

test("subtitle lines wrap CJK per character and Latin at spaces", () => {
  assert.deepEqual(buildNodeFlowSubtitleLines("纸船的远行，雨停了，我们回家。", 8), [
    "纸船的远行，雨停",
    "了，我们回家。",
  ]);
  assert.deepEqual(buildNodeFlowSubtitleLines("the last paper boat sails home", 14), [
    "the last paper",
    "boat sails",
    "home",
  ]);
});

test("subtitle lines normalize whitespace, keep at most three lines and ignore empty text", () => {
  assert.deepEqual(buildNodeFlowSubtitleLines("  a\n\n  b   c ", 10), ["a b c"]);
  assert.deepEqual(buildNodeFlowSubtitleLines("   ", 10), []);
  assert.equal(buildNodeFlowSubtitleLines("abcdefghijklmnopqrstuvwxyz0123456789", 5).length, 3);
});

test("music duck level is proportional with no floor (mute stays silent, low volume ducks)", () => {
  assert.equal(getNodeFlowMusicDuckLevel(0), 0);
  assert.ok(Math.abs(getNodeFlowMusicDuckLevel(0.1) - 0.035) < 1e-9);
  assert.ok(Math.abs(getNodeFlowMusicDuckLevel(0.5) - 0.175) < 1e-9);
  assert.equal(getNodeFlowMusicDuckLevel(-1), 0);
  assert.ok(Math.abs(getNodeFlowMusicDuckLevel(2) - 0.35) < 1e-9);
});
