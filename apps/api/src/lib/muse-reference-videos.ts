import { type GenerationExecutionSpec, readGenerationExecutionSpec } from "@repo/generation-core";
import {
  buildMuseVideo2ApimartBody,
  buildMuseVideo2FalRequest,
  extractVideoTaskPayload,
  MAX_BUFFERED_VIDEO_REFERENCE_SIZE,
  MUSE_VIDEO_2_ENDPOINTS,
  MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS,
  MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS,
  referenceMediaMatchesDeclaredType,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { probeUploadedVideo } from "./internal-media/video-probe";
import { mediaResourceKey } from "./media-resource-access";
import {
  changedClip,
  pinMuseMedia,
  prepareMuseAssets,
  readMuseAssets,
  snapshotDay,
} from "./muse-reference-assets";
import { readR2Bytes } from "./r2";

function invalidClip(): never {
  throw new GenerationTaskSubmissionError(
    "Use a readable MP4, MOV or WebM clip up to 50 MiB. Each video must be at least 4 seconds and all videos together at most 30 seconds.",
    400,
    "INVALID_VIDEO_PARAMETERS",
    { field: "referenceVideos" },
  );
}

type Clip = { url: string; duration: number };

export async function prepareMuseReferenceVideos(
  userId: string,
  urls: readonly string[],
  prior?: readonly string[],
) {
  const unique = new Map<string, Clip>();
  const clips: Clip[] = [];

  let total = 0;
  for (const [index, url] of urls.entries()) {
    const key = mediaResourceKey(url);
    let clip = unique.get(key);
    if (!clip) {
      const bytes = await readR2Bytes(key, MAX_BUFFERED_VIDEO_REFERENCE_SIZE).catch(invalidClip);
      const webm = referenceMediaMatchesDeclaredType(bytes, "video/webm");
      if (!webm && !referenceMediaMatchesDeclaredType(bytes, "video/mp4")) invalidClip();
      const { duration } = await probeUploadedVideo(bytes, webm ? "matroska" : "mov").catch(
        invalidClip,
      );
      if (
        !duration ||
        !Number.isFinite(duration) ||
        duration < MUSE_VIDEO_2_MIN_REFERENCE_VIDEO_SECONDS ||
        total + duration > MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS
      )
        invalidClip();

      const ext = webm ? "webm" : bytes.toString("ascii", 8, 12) === "qt  " ? "mov" : "mp4";
      const pinned = await pinMuseMedia(
        userId,
        bytes,
        ext,
        webm ? "video/webm" : ext === "mov" ? "video/quicktime" : "video/mp4",
        prior?.[index],
      );
      clip = { url: pinned, duration };
      unique.set(key, clip);
    }
    total += clip.duration;
    if (total > MUSE_VIDEO_2_MAX_REFERENCE_TOTAL_SECONDS) invalidClip();
    clips.push(clip);
  }
  return {
    referenceVideos: clips.map((c) => c.url),
    referenceVideoSeconds: clips.map((c) => c.duration),
  };
}

export function museVideoSnapshots(spec: GenerationExecutionSpec | null, count: number): string[] {
  const urls = spec?.input.video_urls;
  const validRoute =
    (spec?.adapterKind === "apimart-video" && spec.endpoint === "v1/videos/generations") ||
    (spec?.adapterKind === "fal-video" && spec.endpoint === MUSE_VIDEO_2_ENDPOINTS.video);
  if (
    !validRoute ||
    !Array.isArray(urls) ||
    urls.length !== count ||
    !urls.every(
      (url) =>
        typeof url === "string" &&
        /\/generation-prepared\/muse\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.(mp4|mov|webm)$/.test(url),
    )
  )
    changedClip();
  return urls;
}

export async function refreshMuseVideoSnapshots(userId: string, payload: Record<string, unknown>) {
  const request = extractVideoTaskPayload(payload).payload;
  const spec = readGenerationExecutionSpec(payload);
  const prior = readMuseAssets(request, spec);
  const refreshed = await prepareMuseAssets(userId, request, prior);
  if (request.referenceVideos?.length) {
    const previous = museVideoSnapshots(spec, request.referenceVideos.length);
    if (previous.every((url) => url.includes(`/muse/${snapshotDay()}/`))) {
      refreshed.referenceVideos = previous;
    } else {
      const current = await prepareMuseReferenceVideos(userId, request.referenceVideos, previous);
      if (
        current.referenceVideoSeconds.some(
          (duration, index) => duration !== request.referenceVideoSeconds?.[index],
        )
      )
        changedClip();
      refreshed.referenceVideos = current.referenceVideos;
    }
  }
  if (!spec) return;
  if (spec.adapterKind === "apimart-video") {
    if (spec.endpoint !== "v1/videos/generations") changedClip();
    return { ...spec, input: buildMuseVideo2ApimartBody(refreshed) };
  }
  const compiled = buildMuseVideo2FalRequest(refreshed);
  if (compiled.endpoint !== spec.endpoint) changedClip();
  return { ...spec, input: compiled.input };
}
