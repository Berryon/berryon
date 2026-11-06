import assert from "node:assert/strict";
import test from "node:test";
import {
  clampVideoTime,
  formatVideoTime,
  getVideoKeyboardCommand,
  getVideoKeyboardSeekDelta,
  getVideoProgressPercent,
  getVideoSeekDelta,
  normalizeVideoDuration,
} from "./canvas-video-playback";

test("video time formatting handles minutes, hours and invalid input", () => {
  assert.equal(formatVideoTime(0), "0:00");
  assert.equal(formatVideoTime(9.8), "0:09");
  assert.equal(formatVideoTime(65), "1:05");
  assert.equal(formatVideoTime(3661), "1:01:01");
  assert.equal(formatVideoTime(Number.NaN), "0:00");
  assert.equal(formatVideoTime(-4), "0:00");
});

test("duration and seek values clamp instead of producing NaN", () => {
  assert.equal(normalizeVideoDuration(Number.POSITIVE_INFINITY), 0);
  assert.equal(normalizeVideoDuration(12), 12);
  assert.equal(clampVideoTime(4, 12), 4);
  assert.equal(clampVideoTime(40, 12), 12);
  assert.equal(clampVideoTime(-2, 12), 0);
  assert.equal(clampVideoTime(4, 0), 0);
  assert.equal(getVideoProgressPercent(6, 12), 50);
  assert.equal(getVideoProgressPercent(6, 0), 0);
});

test("seek steps keep the large jump for shift-modified arrows", () => {
  assert.equal(getVideoSeekDelta(false), 5);
  assert.equal(getVideoSeekDelta(true), 10);
  assert.equal(getVideoKeyboardSeekDelta("seek-backward", false), -5);
  assert.equal(getVideoKeyboardSeekDelta("seek-forward", true), 10);
});

test("keyboard shortcuts map to playback commands only", () => {
  assert.equal(getVideoKeyboardCommand(" "), "toggle");
  assert.equal(getVideoKeyboardCommand("ArrowLeft"), "seek-backward");
  assert.equal(getVideoKeyboardCommand("ArrowRight"), "seek-forward");
  assert.equal(getVideoKeyboardCommand("m"), "toggle-mute");
  assert.equal(getVideoKeyboardCommand("Enter"), null);
  assert.equal(getVideoKeyboardCommand("Escape"), null);
});
