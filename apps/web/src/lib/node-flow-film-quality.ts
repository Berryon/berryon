import {
  NODE_FLOW_FILM_QUALITIES,
  type NodeFlowFilmQuality,
  nodeFlowFilmQualitySchema,
} from "@repo/shared";

/**
 * Output size/bitrate presets for the client-side film export.
 *
 * Pure so the choice is testable without WebCodecs. A timeline or playlist export renders exactly
 * the selected resolution in the film's aspect ratio: the short side is the preset (1080 or 720),
 * the long side follows the aspect ratio, and both are even (H.264 4:2:0 requirement). The film's
 * aspect ratio is the standard ratio that covers most of the film's running time, so one odd clip
 * (for example a 736x400 upload) cannot change the frame. Both the WebCodecs MP4 path and the
 * MediaRecorder fallback draw into a canvas of this size, so they produce the same dimensions.
 */

export { NODE_FLOW_FILM_QUALITIES, type NodeFlowFilmQuality };

export const NODE_FLOW_FILM_DEFAULT_QUALITY: NodeFlowFilmQuality = "1080p";

/** Standard frame ratios a film can snap to, widest first. */
export const NODE_FLOW_FILM_ASPECT_RATIOS = [
  "21:9",
  "16:9",
  "3:2",
  "4:3",
  "1:1",
  "3:4",
  "2:3",
  "9:16",
] as const;
export type NodeFlowFilmAspectRatio = (typeof NODE_FLOW_FILM_ASPECT_RATIOS)[number];

export const NODE_FLOW_FILM_DEFAULT_ASPECT_RATIO: NodeFlowFilmAspectRatio = "16:9";

export interface NodeFlowFilmOutputSpec {
  width: number;
  height: number;
  /** Video bitrate in bits per second (audio is encoded separately). */
  videoBitrate: number;
}

const PRESETS: Record<NodeFlowFilmQuality, { shortSide: number; bitrate: number }> = {
  // A 2-minute 1080p film lands near 78 MB, so it stays under the 100 MiB video upload limit.
  "1080p": { shortSide: 1080, bitrate: 5_000_000 },
  // About 39 MB for 2 minutes: the size to share or to use as a gallery preview.
  "720p": { shortSide: 720, bitrate: 2_500_000 },
};

const MIN_VIDEO_BITRATE = 1_000_000;

export function isNodeFlowFilmQuality(value: unknown): value is NodeFlowFilmQuality {
  return nodeFlowFilmQualitySchema.safeParse(value).success;
}

function toEven(value: number): number {
  const rounded = Math.round(value);
  return Math.max(2, rounded - (rounded % 2));
}

function ratioValue(ratio: NodeFlowFilmAspectRatio): number {
  const [width, height] = ratio.split(":").map(Number) as [number, number];
  return width / height;
}

function bitrateFor(quality: NodeFlowFilmQuality, width: number, height: number): number {
  const preset = PRESETS[quality];
  // Presets are tuned for a 16:9 frame; narrower frames carry fewer pixels and need fewer bits.
  const presetPixels = (preset.shortSide * preset.shortSide * 16) / 9;
  const pixelRatio = Math.min(1, (width * height) / presetPixels);
  return Math.max(MIN_VIDEO_BITRATE, Math.round(preset.bitrate * pixelRatio));
}

/** Snap a frame size to the closest standard ratio (log distance, so 2:1 and 1:2 are symmetric). */
export function snapNodeFlowFilmAspectRatio(
  width: number,
  height: number,
): NodeFlowFilmAspectRatio | null {
  if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0)) return null;
  const target = Math.log(width / height);
  let best: NodeFlowFilmAspectRatio = NODE_FLOW_FILM_ASPECT_RATIOS[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const ratio of NODE_FLOW_FILM_ASPECT_RATIOS) {
    const distance = Math.abs(Math.log(ratioValue(ratio)) - target);
    if (distance < bestDistance) {
      best = ratio;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The film's aspect ratio: the snapped ratio with the most running time. Ties go to the ratio that
 * appears first, and clips without known dimensions are ignored. No usable clip means 16:9.
 */
export function resolveNodeFlowFilmAspectRatio(
  clips: readonly { width: number; height: number; seconds?: number }[],
): NodeFlowFilmAspectRatio {
  const totals = new Map<NodeFlowFilmAspectRatio, number>();
  for (const clip of clips) {
    const ratio = snapNodeFlowFilmAspectRatio(clip.width, clip.height);
    if (!ratio) continue;
    const seconds =
      clip.seconds !== undefined && Number.isFinite(clip.seconds) && clip.seconds > 0
        ? clip.seconds
        : 1;
    totals.set(ratio, (totals.get(ratio) ?? 0) + seconds);
  }
  let best: NodeFlowFilmAspectRatio = NODE_FLOW_FILM_DEFAULT_ASPECT_RATIO;
  let bestSeconds = 0;
  // Map iteration follows insertion order, so the first ratio wins a tie.
  for (const [ratio, seconds] of totals) {
    if (seconds > bestSeconds) {
      best = ratio;
      bestSeconds = seconds;
    }
  }
  return best;
}

/**
 * Exact export frame for a resolution and aspect ratio: the short side equals the preset and the
 * long side follows the ratio. Sources of any size are scaled (up or down) to cover this frame.
 */
export function resolveNodeFlowFilmOutput(
  quality: NodeFlowFilmQuality,
  aspectRatio: NodeFlowFilmAspectRatio,
): NodeFlowFilmOutputSpec {
  const safeQuality = isNodeFlowFilmQuality(quality) ? quality : NODE_FLOW_FILM_DEFAULT_QUALITY;
  const safeRatio = NODE_FLOW_FILM_ASPECT_RATIOS.includes(aspectRatio)
    ? aspectRatio
    : NODE_FLOW_FILM_DEFAULT_ASPECT_RATIO;
  const { shortSide } = PRESETS[safeQuality];
  const ratio = ratioValue(safeRatio);
  const width = ratio >= 1 ? toEven(shortSide * ratio) : shortSide;
  const height = ratio >= 1 ? shortSide : toEven(shortSide / ratio);
  return { width, height, videoBitrate: bitrateFor(safeQuality, width, height) };
}

/**
 * Size for exports that have no resolution setting (a single trimmed clip): keep the source frame,
 * scaling down only when its short side exceeds 1080, so a trim never upscales its own clip.
 */
export function resolveNodeFlowFilmSourceOutput(
  sourceWidth: number,
  sourceHeight: number,
): NodeFlowFilmOutputSpec {
  const width = Number.isFinite(sourceWidth) && sourceWidth > 0 ? sourceWidth : 1280;
  const height = Number.isFinite(sourceHeight) && sourceHeight > 0 ? sourceHeight : 720;
  const scale = Math.min(1, PRESETS["1080p"].shortSide / Math.min(width, height));
  const outWidth = toEven(width * scale);
  const outHeight = toEven(height * scale);
  return {
    width: outWidth,
    height: outHeight,
    videoBitrate: bitrateFor("1080p", outWidth, outHeight),
  };
}
