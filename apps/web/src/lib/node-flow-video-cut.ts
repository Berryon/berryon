/**
 * D05 smart cut (local): detect hard cuts from per-frame signatures.
 *
 * The caller samples frames locally (canvas 2D, no provider calls) into a normalized signature such
 * (e.g. a downscaled grayscale frame or any non-negative feature vector). This module compares
 * L1 ratio (`Σ|a-b| / Σ|a+b|`, always in [0,1], safe for all-black frames), keeps local peaks above
 * a threshold and turns them into minimum-length segments. Pure, no DOM, no network.
 */

export interface NodeFlowVideoCutOptions {
  /** Signature distance above which a change may be a cut (default 0.18). */
  threshold?: number;
  /** Minimum seconds per segment on both sides of a cut (default 0.8). */
  minSegmentSeconds?: number;
  /** Peak must exceed its strongest neighbour by this factor (default 1: no prominence test). */
  peakProminence?: number;
}

export const NODE_FLOW_VIDEO_CUT_DEFAULTS = {
  threshold: 0.18,
  minSegmentSeconds: 0.8,
  peakProminence: 1,
} as const;

/** Frame times come from float division; treat exact-boundary gaps as satisfying the minimum. */
const MIN_SEGMENT_EPSILON = 1e-9;

export interface NodeFlowVideoSegment {
  trimStart: number;
  trimEnd: number;
}

function roundSeconds(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function signatureValue(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.abs(value) : 0;
}

/** Symmetric L1 ratio between two signatures; missing bins count as 0, all-zero frames diff 0. */
function signatureDistance(left: readonly number[], right: readonly number[]): number {
  const length = Math.max(left.length, right.length);
  let numerator = 0;
  let denominator = 0;
  for (let index = 0; index < length; index += 1) {
    const a = signatureValue(left[index]);
    const b = signatureValue(right[index]);
    numerator += Math.abs(a - b);
    denominator += Math.abs(a + b);
  }
  if (denominator <= 0) return 0;
  return Math.min(1, numerator / denominator);
}

/**
 * Detect hard cuts from frame signatures.
 *
 * Each consecutive pair contributes one difference; a cut candidate is a local peak strictly above
 * the threshold that is also at least `minSegmentSeconds` from the previous cut (or the start) and
 * from the end of the clip. Returned times are ascending, deduplicated and rounded to milliseconds.
 * Invalid sampling inputs or fewer than two frames yield no cuts.
 */
export function detectNodeFlowVideoCuts(
  frameSignatures: readonly (readonly number[])[],
  sampleFps: number,
  durationSeconds: number,
  options: NodeFlowVideoCutOptions = {},
): number[] {
  if (!Array.isArray(frameSignatures) || frameSignatures.length < 2) return [];
  if (!Number.isFinite(sampleFps) || sampleFps <= 0) return [];
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return [];

  const threshold =
    typeof options.threshold === "number" &&
    Number.isFinite(options.threshold) &&
    options.threshold > 0
      ? options.threshold
      : NODE_FLOW_VIDEO_CUT_DEFAULTS.threshold;
  const minSegmentSeconds =
    typeof options.minSegmentSeconds === "number" &&
    Number.isFinite(options.minSegmentSeconds) &&
    options.minSegmentSeconds > 0
      ? options.minSegmentSeconds
      : NODE_FLOW_VIDEO_CUT_DEFAULTS.minSegmentSeconds;
  const peakProminence =
    typeof options.peakProminence === "number" &&
    Number.isFinite(options.peakProminence) &&
    options.peakProminence >= 1
      ? options.peakProminence
      : NODE_FLOW_VIDEO_CUT_DEFAULTS.peakProminence;

  const differences: number[] = [];
  for (let index = 1; index < frameSignatures.length; index += 1) {
    const previous = frameSignatures[index - 1] ?? [];
    const current = frameSignatures[index] ?? [];
    differences.push(signatureDistance(previous, current));
  }

  const cuts: number[] = [];
  let lastCut = 0;
  for (let index = 0; index < differences.length; index += 1) {
    const difference = differences[index] ?? 0;
    if (difference <= threshold) continue;
    const before = index === 0 ? Number.NEGATIVE_INFINITY : (differences[index - 1] ?? 0);
    const after =
      index + 1 >= differences.length ? Number.NEGATIVE_INFINITY : (differences[index + 1] ?? 0);
    if (!(difference > before && difference > after)) continue;
    if (peakProminence > 1) {
      const neighbour = Math.max(before, after, 0);
      if (neighbour > 0 && difference < neighbour * peakProminence) continue;
    }

    // Boundary sits between frame `index` and `index + 1`, i.e. at the next frame's time.
    const time = roundSeconds((index + 1) / sampleFps);
    if (time - lastCut < minSegmentSeconds - MIN_SEGMENT_EPSILON) continue;
    if (durationSeconds - time < minSegmentSeconds - MIN_SEGMENT_EPSILON) continue;
    cuts.push(time);
    lastCut = time;
  }
  return [...new Set(cuts)].sort((left, right) => left - right);
}

/**
 * Turn cut times into continuous, ordered segments covering `[0, durationSeconds]`.
 *
 * Invalid durations produce `[]`. Invalid/duplicate/out-of-range cut times are ignored and the rest
 * sorted. A trailing segment shorter than `minSegmentSeconds` is merged into the previous segment;
 * with no cuts the whole clip is a single segment.
 */
export function describeNodeFlowVideoSegments(
  cutTimes: readonly number[],
  durationSeconds: number,
  minSegmentSeconds: number = NODE_FLOW_VIDEO_CUT_DEFAULTS.minSegmentSeconds,
): NodeFlowVideoSegment[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return [];
  const safeMinimum =
    typeof minSegmentSeconds === "number" &&
    Number.isFinite(minSegmentSeconds) &&
    minSegmentSeconds > 0
      ? minSegmentSeconds
      : NODE_FLOW_VIDEO_CUT_DEFAULTS.minSegmentSeconds;

  const boundaries = Array.isArray(cutTimes)
    ? [
        ...new Set(
          cutTimes.filter((time) => Number.isFinite(time) && time > 0 && time < durationSeconds),
        ),
      ].sort((left, right) => left - right)
    : [];

  const segments: NodeFlowVideoSegment[] = [];
  let start = 0;
  for (const boundary of boundaries) {
    if (boundary <= start) continue;
    segments.push({ trimStart: start, trimEnd: boundary });
    start = boundary;
  }
  segments.push({ trimStart: start, trimEnd: durationSeconds });

  if (segments.length > 1) {
    const tail = segments[segments.length - 1];
    const previous = segments[segments.length - 2];
    if (tail && previous && tail.trimEnd - tail.trimStart < safeMinimum) {
      segments.pop();
      segments[segments.length - 1] = { trimStart: previous.trimStart, trimEnd: durationSeconds };
    }
  }
  return segments;
}
