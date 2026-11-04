import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDIO_SUBTITLE_MAX_LENGTH,
  buildNodeFlowAudioSubtitlePayload,
  computeNodeFlowAudioWaveform,
  formatNodeFlowAudioDuration,
  getAudioNodeGenerationOutcome,
  NODE_FLOW_AUDIO_WAVEFORM_BARS,
  normalizeNodeFlowAudioSubtitle,
  shouldCreateNodeFlowAudioSubtitle,
} from "./node-flow-audio-node.ts";

/** D06 audio-node pure helpers: waveform bars, subtitle payload and duration labels. */

function assertClose(actual: number, expected: number): void {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not close to ${expected}`);
}

test("waveform reduces samples to normalized RMS bars", () => {
  assert.equal(NODE_FLOW_AUDIO_WAVEFORM_BARS, 48);
  assert.deepEqual(computeNodeFlowAudioWaveform([1, 1, 0.5, 0.5], 2), [1, 0.5]);
  // Negative samples keep their magnitude.
  assert.deepEqual(computeNodeFlowAudioWaveform([-1, -1, 0.5, 0.5], 2), [1, 0.5]);
  // Default bar count is fixed and the loudest bar normalizes to exactly 1.
  const samples = Array.from({ length: 960 }, (_, index) => (index % 3 === 0 ? 0.8 : 0.2));
  const waveform = computeNodeFlowAudioWaveform(samples);
  assert.equal(waveform.length, NODE_FLOW_AUDIO_WAVEFORM_BARS);
  assert.equal(Math.max(...waveform), 1);
  for (const bar of waveform) assert.ok(bar >= 0 && bar <= 1 && Number.isFinite(bar));
});

test("all-silent audio renders zero bars", () => {
  assert.deepEqual(
    computeNodeFlowAudioWaveform(new Float32Array(128), 8),
    Array.from({ length: 8 }, () => 0),
  );
});

test("empty or invalid waveform input returns no bars", () => {
  assert.deepEqual(computeNodeFlowAudioWaveform([]), []);
  assert.deepEqual(computeNodeFlowAudioWaveform([1, 2, 3], 0), []);
  assert.deepEqual(computeNodeFlowAudioWaveform([1, 2, 3], -4), []);
  assert.deepEqual(computeNodeFlowAudioWaveform([1, 2, 3], Number.NaN), []);
  assert.deepEqual(computeNodeFlowAudioWaveform(null as never), []);
  assert.deepEqual(computeNodeFlowAudioWaveform({} as never), []);
});

test("non-finite samples count as silence and bars stay clamped", () => {
  assert.deepEqual(
    computeNodeFlowAudioWaveform([Number.NaN, Number.POSITIVE_INFINITY, 1, 1], 1),
    [1],
  );
  const mixed = computeNodeFlowAudioWaveform(
    [Number.NaN, Number.POSITIVE_INFINITY, 1, 1, 0.5, 0.5, 0.5, 0.5],
    2,
  );
  assert.equal(mixed.length, 2);
  assert.equal(mixed[0], 1);
  assertClose(mixed[1] ?? 0, Math.SQRT1_2);
});

test("undersampled audio still yields one bar per requested bucket", () => {
  const waveform = computeNodeFlowAudioWaveform([1, -1], 4);
  assert.equal(waveform.length, 4);
  for (const bar of waveform) {
    assert.ok(bar >= 0 && bar <= 1);
    assert.equal(bar, 1);
  }
});

test("subtitle normalization trims, caps and guards non-strings", () => {
  assert.equal(normalizeNodeFlowAudioSubtitle("  Hello world  "), "Hello world");
  assert.equal(normalizeNodeFlowAudioSubtitle("x".repeat(600)).length, AUDIO_SUBTITLE_MAX_LENGTH);
  assert.equal(AUDIO_SUBTITLE_MAX_LENGTH, 500);
  assert.equal(normalizeNodeFlowAudioSubtitle("   "), "");
  for (const value of [null, undefined, 42, {}]) {
    assert.equal(normalizeNodeFlowAudioSubtitle(value as never), "");
  }
});

test("subtitle creation only happens when enabled with non-empty text", () => {
  assert.equal(shouldCreateNodeFlowAudioSubtitle(true, "Line"), true);
  assert.equal(shouldCreateNodeFlowAudioSubtitle(true, "  Line  "), true);
  assert.equal(shouldCreateNodeFlowAudioSubtitle(false, "Line"), false);
  assert.equal(shouldCreateNodeFlowAudioSubtitle(true, "   "), false);
  assert.equal(shouldCreateNodeFlowAudioSubtitle(true, null), false);
  assert.equal(shouldCreateNodeFlowAudioSubtitle(true, 42 as never), false);
});

test("subtitle payload carries normalized text, a 32-char title and the audio node id", () => {
  assert.equal(buildNodeFlowAudioSubtitlePayload("audio-1", "   "), null);
  assert.equal(buildNodeFlowAudioSubtitlePayload("audio-1", null as never), null);

  assert.deepEqual(buildNodeFlowAudioSubtitlePayload("audio-1", "  Hello there  "), {
    title: "Hello there",
    text: "Hello there",
    sourceNodeId: "audio-1",
  });

  const long = buildNodeFlowAudioSubtitlePayload("audio-2", "字".repeat(100));
  assert.ok(long);
  assert.equal(long.title.length, 32);
  assert.equal(long.text.length, 100);
  assert.equal(long.sourceNodeId, "audio-2");

  const capped = buildNodeFlowAudioSubtitlePayload("audio-3", "y".repeat(800));
  assert.ok(capped);
  assert.equal(capped.text.length, 500);
});

test("duration labels use m:ss below an hour and h:mm:ss from an hour up", () => {
  for (const [input, expected] of [
    [0, "0:00"],
    [0.4, "0:00"],
    [12.5, "0:13"],
    [59.4, "0:59"],
    [59.5, "1:00"],
    [60, "1:00"],
    [359, "5:59"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3661.4, "1:01:01"],
    [7200, "2:00:00"],
  ] as const) {
    assert.equal(formatNodeFlowAudioDuration(input), expected, String(input));
  }
  for (const invalid of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
    assert.equal(formatNodeFlowAudioDuration(invalid), "0:00");
  }
});

test("generation outcome distinguishes success, missing subtitle and failed audio", () => {
  assert.equal(
    getAudioNodeGenerationOutcome({
      audioPersisted: true,
      subtitleRequested: true,
      subtitlePersisted: true,
    }),
    "success",
  );
  assert.equal(
    getAudioNodeGenerationOutcome({
      audioPersisted: true,
      subtitleRequested: true,
      subtitlePersisted: false,
    }),
    "partial",
  );
  assert.equal(
    getAudioNodeGenerationOutcome({
      audioPersisted: false,
      subtitleRequested: true,
      subtitlePersisted: false,
    }),
    "failed",
  );
});
