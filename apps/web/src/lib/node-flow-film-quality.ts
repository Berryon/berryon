/**
 * Output size/bitrate presets for the client-side film export.
 *
 * Pure so the choice is testable without WebCodecs: the exporter resolves a preset against the
 * first clip's real dimensions, never upscales, keeps the aspect ratio, and rounds to even
 * dimensions (H.264 4:2:0 requirement).
 */

export const NODE_FLOW_FILM_QUALITIES = ["1080p", "720p"] as const;
export type NodeFlowFilmQuality = (typeof NODE_FLOW_FILM_QUALITIES)[number];

export const NODE_FLOW_FILM_DEFAULT_QUALITY: NodeFlowFilmQuality = "1080p";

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
  return (
    typeof value === "string" && (NODE_FLOW_FILM_QUALITIES as readonly string[]).includes(value)
  );
}

function toEven(value: number): number {
  const rounded = Math.round(value);
  return Math.max(2, rounded - (rounded % 2));
}

/**
 * Resolve the export size for a source frame: scale so the SHORT side matches the preset (works
 * for landscape and portrait), never upscale, and scale the bitrate down by the pixel ratio when
 * the source is smaller than the preset frame.
 */
export function resolveNodeFlowFilmOutput(
  quality: NodeFlowFilmQuality,
  sourceWidth: number,
  sourceHeight: number,
): NodeFlowFilmOutputSpec {
  const preset = PRESETS[isNodeFlowFilmQuality(quality) ? quality : NODE_FLOW_FILM_DEFAULT_QUALITY];
  const width = Number.isFinite(sourceWidth) && sourceWidth > 0 ? sourceWidth : 1280;
  const height = Number.isFinite(sourceHeight) && sourceHeight > 0 ? sourceHeight : 720;
  const scale = Math.min(1, preset.shortSide / Math.min(width, height));
  const outWidth = toEven(width * scale);
  const outHeight = toEven(height * scale);
  const presetPixels = (preset.shortSide * preset.shortSide * 16) / 9;
  const pixelRatio = Math.min(1, (outWidth * outHeight) / presetPixels);
  return {
    width: outWidth,
    height: outHeight,
    videoBitrate: Math.max(MIN_VIDEO_BITRATE, Math.round(preset.bitrate * pixelRatio)),
  };
}
