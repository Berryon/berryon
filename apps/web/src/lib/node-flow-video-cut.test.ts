import assert from "node:assert/strict";
import test from "node:test";
import {
  describeNodeFlowVideoSegments,
  detectNodeFlowVideoCuts,
  NODE_FLOW_VIDEO_CUT_DEFAULTS,
} from "./node-flow-video-cut.ts";

/** D05 smart cut detection: local frame-signature diff, peaks, minimum segments. */

const A = [1, 0];
const B = [0, 1];
const C = [0.5, 0.5];

function frames(...signatures: number[][]): number[][] {
  return signatures;
}

test("defaults and invalid inputs yield no cuts", () => {
  assert.deepEqual(NODE_FLOW_VIDEO_CUT_DEFAULTS, {
    threshold: 0.18,
    minSegmentSeconds: 0.8,
    peakProminence: 1,
  });
  assert.deepEqual(detectNodeFlowVideoCuts([], 1, 4), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A), 1, 4), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A), 0, 4), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A), Number.NaN, 4), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A), 1, 0), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A), 1, Number.POSITIVE_INFINITY), []);
});

test("a single signature change becomes one cut", () => {
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, B, B), 1, 4), [2]);
  assert.deepEqual(detectNodeFlowVideoCuts(frames(B, B, A, A), 1, 4), [2]);
});

test("two changes become two local-peak cuts", () => {
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, B, B, C, C), 1, 6), [2, 4]);
});

test("similar frames below the threshold do not cut", () => {
  const soft = [0.9, 0.1];
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, soft, soft), 1, 4), []);
  // A lower explicit threshold detects the same gentle change.
  assert.deepEqual(
    detectNodeFlowVideoCuts(frames(A, A, soft, soft), 1, 4, { threshold: 0.05 }),
    [2],
  );
});

test("minimum segment length filters cuts too close together", () => {
  // Transitions at 1.0s and 1.5s (sampleFps 4): the second is only 0.5s from the first.
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A, A, B, B, C, C), 4, 2), [1]);
});

test("cuts too close to the end are filtered but an exact minimum gap is kept", () => {
  // 8 frames at 2fps, clip 4s: the change happens at 3.5s → only 0.5s left.
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A, A, A, A, A, B), 2, 4), []);
  // 20 frames at 5fps, clip 4s: change at exactly 3.2s → exactly 0.8s left.
  const exact = [...Array.from({ length: 16 }, () => A), ...Array.from({ length: 4 }, () => B)];
  assert.deepEqual(detectNodeFlowVideoCuts(exact, 5, 4), [3.2]);
});

test("cut times are rounded to milliseconds", () => {
  // Change between frames 4 and 5 at sampleFps 3 → 5/3 = 1.666… seconds → 1.667.
  assert.deepEqual(detectNodeFlowVideoCuts(frames(A, A, A, A, A, B, B), 3, 3), [1.667]);
});

test("signatures of different lengths are compared bin-wise without throwing", () => {
  assert.deepEqual(detectNodeFlowVideoCuts(frames([1, 1], [0], [0.5, 0.5, 0.5]), 1, 3), []);
  assert.deepEqual(detectNodeFlowVideoCuts(frames([1, 0], [0, 1], [0, 1], [1, 0]), 1, 4), [1, 3]);
});

test("all-black frames and non-finite bins compare as zero", () => {
  assert.deepEqual(detectNodeFlowVideoCuts(frames([0, 0], [0, 0], [0, 0]), 1, 3), []);
  assert.deepEqual(
    detectNodeFlowVideoCuts(
      frames([Number.NaN, Number.POSITIVE_INFINITY], [Number.NaN, Number.POSITIVE_INFINITY]),
      1,
      2,
    ),
    [],
  );
});

test("describe turns cuts into continuous non-overlapping segments", () => {
  assert.deepEqual(describeNodeFlowVideoSegments([], 5), [{ trimStart: 0, trimEnd: 5 }]);
  assert.deepEqual(describeNodeFlowVideoSegments([2], 5), [
    { trimStart: 0, trimEnd: 2 },
    { trimStart: 2, trimEnd: 5 },
  ]);

  const segments = describeNodeFlowVideoSegments([4, 1, 3], 6);
  assert.deepEqual(segments, [
    { trimStart: 0, trimEnd: 1 },
    { trimStart: 1, trimEnd: 3 },
    { trimStart: 3, trimEnd: 4 },
    { trimStart: 4, trimEnd: 6 },
  ]);
  let cursor = 0;
  for (const segment of segments) {
    assert.equal(segment.trimStart, cursor);
    assert.ok(segment.trimEnd > segment.trimStart);
    cursor = segment.trimEnd;
  }
  assert.equal(cursor, 6);
});

test("describe ignores invalid/duplicate cuts and merges a short tail", () => {
  assert.deepEqual(describeNodeFlowVideoSegments([3, 1, 3, Number.NaN, -1, 6], 5), [
    { trimStart: 0, trimEnd: 1 },
    { trimStart: 1, trimEnd: 3 },
    { trimStart: 3, trimEnd: 5 },
  ]);
  // A tail shorter than the minimum merges into the previous segment.
  assert.deepEqual(describeNodeFlowVideoSegments([4.5], 5), [{ trimStart: 0, trimEnd: 5 }]);
  assert.deepEqual(describeNodeFlowVideoSegments([4.5], 5, 0.6), [{ trimStart: 0, trimEnd: 5 }]);
  // A tail exactly at the minimum stays separate.
  assert.deepEqual(describeNodeFlowVideoSegments([4.5], 5, 0.5), [
    { trimStart: 0, trimEnd: 4.5 },
    { trimStart: 4.5, trimEnd: 5 },
  ]);
  // Invalid durations produce no segments; a valid clip without cuts is one whole segment.
  for (const duration of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.deepEqual(describeNodeFlowVideoSegments([1], duration), []);
  }
  assert.deepEqual(describeNodeFlowVideoSegments([], 0.5), [{ trimStart: 0, trimEnd: 0.5 }]);
});

test("detected cuts describe the original clip exactly", () => {
  const cuts = detectNodeFlowVideoCuts(frames(A, A, B, B, C, C), 1, 6);
  assert.deepEqual(describeNodeFlowVideoSegments(cuts, 6), [
    { trimStart: 0, trimEnd: 2 },
    { trimStart: 2, trimEnd: 4 },
    { trimStart: 4, trimEnd: 6 },
  ]);
});

test("peak prominence suppresses a peak that is barely above its neighbours", () => {
  // Crafted 1D signatures: diffs are .25 (frame 1->2), .32 (2->3), .26 (3->4); the .32 peak is
  // above the threshold but only 1.23x its strongest neighbour, i.e. a fast-motion ripple.
  const signatures = [[1], [1.666667], [3.235294], [5.508196]];
  assert.deepEqual(
    detectNodeFlowVideoCuts(signatures, 2, 4, {
      threshold: 0.3,
      minSegmentSeconds: 1,
      peakProminence: 1.3,
    }),
    [],
  );
  assert.deepEqual(
    detectNodeFlowVideoCuts(signatures, 2, 4, { threshold: 0.3, minSegmentSeconds: 1 }),
    [1],
  );
});

test("a strong isolated cut passes the prominence test", () => {
  const dark = [0, 0, 0, 0];
  const bright = [1, 1, 1, 1];
  const signatures = [dark, dark, dark, bright, bright, bright];
  assert.deepEqual(
    detectNodeFlowVideoCuts(signatures, 2, 3, {
      threshold: 0.2,
      minSegmentSeconds: 0.5,
      peakProminence: 1.3,
    }),
    [1.5],
  );
});
