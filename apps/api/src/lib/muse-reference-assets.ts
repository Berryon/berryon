import { createHash } from "node:crypto";
import type { GenerationExecutionSpec } from "@repo/generation-core";
import {
  type GenerateVideoTaskRequest,
  getReferenceImagePreparationSpec,
  MAX_ASSET_AUDIO_SIZE,
  MAX_ASSET_IMAGE_SIZE,
  MUSE_VIDEO_2_ENDPOINTS,
  referenceMediaMatchesDeclaredType,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { prepareImage } from "./image-processing";
import { mediaResourceKey } from "./media-resource-access";
import { readR2Bytes, uploadToR2 } from "./r2";
import { museAudioMimeType } from "./resolve-upstream-media-url";

export function snapshotDay() {
  return new Date().toISOString().slice(0, 10);
}

export function changedClip(): never {
  throw new GenerationTaskSubmissionError(
    "The original media is no longer available. Submit a new generation with your current inputs.",
    409,
    "GENERATION_RETRY_INPUT_CHANGED",
  );
}

export async function pinMuseMedia(
  userId: string,
  data: Buffer,
  extension: string,
  contentType: string,
  prior?: string,
) {
  const digest = createHash("sha256")
    .update(userId)
    .update("\0")
    .update(contentType)
    .update("\0")
    .update(data)
    .digest("hex");
  const file = `${digest}.${extension}`;
  if (prior && !prior.endsWith(`/${file}`)) changedClip();
  return (
    await uploadToR2({
      key: `generation-prepared/muse/${snapshotDay()}/${file}`,
      data,
      contentType,
      onlyIfAbsent: true,
    })
  ).url;
}

function invalidAudio(): never {
  throw new GenerationTaskSubmissionError(
    "Use MP3, WAV, OGG, M4A, AAC or WebM audio up to 30 MiB for Muse Video 2.",
    400,
    "INVALID_VIDEO_PARAMETERS",
    { field: "referenceAudios" },
  );
}

async function pinAudio(userId: string, key: string, prior?: string) {
  let mime: string;
  try {
    mime = museAudioMimeType(key);
  } catch {
    invalidAudio();
  }
  const bytes = await readR2Bytes(key, MAX_ASSET_AUDIO_SIZE).catch(invalidAudio);
  const signature =
    mime === "audio/webm" ? "video/webm" : mime === "audio/aac" ? "audio/mpeg" : mime;
  if (!referenceMediaMatchesDeclaredType(bytes, signature)) invalidAudio();
  return pinMuseMedia(userId, bytes, key.split(".").pop()!.toLowerCase(), mime, prior);
}

async function pinImage(userId: string, key: string, prior?: string) {
  const spec = getReferenceImagePreparationSpec("video");
  const image = await readR2Bytes(key, MAX_ASSET_IMAGE_SIZE)
    .then((bytes) => prepareImage(bytes, { ...spec, format: spec.imageFormat }))
    .catch(() => {
      throw new GenerationTaskSubmissionError(
        "Use a readable reference image up to 20 MiB.",
        400,
        "INVALID_REFERENCE_IMAGE",
      );
    });
  return pinMuseMedia(
    userId,
    image.data,
    image.mimeType === "image/png" ? "png" : "jpg",
    image.mimeType,
    prior,
  );
}

export function isMutableMuseImage(url: string) {
  return mediaResourceKey(url).startsWith("assets/");
}

export async function prepareMuseAssets(
  userId: string,
  request: GenerateVideoTaskRequest,
  prior?: GenerateVideoTaskRequest,
) {
  const unique = new Map<string, string>();
  async function pin(url: string, audio: boolean, previous?: string) {
    if (!audio && !isMutableMuseImage(url)) return url;
    if (previous?.includes(`/muse/${snapshotDay()}/`)) return previous;
    const key = mediaResourceKey(url);
    const id = `${audio}:${key}`;
    const existing = unique.get(id);
    if (existing) return existing;
    const result = await (audio ? pinAudio : pinImage)(userId, key, previous);
    unique.set(id, result);
    return result;
  }
  const pinned = { ...request };
  if (request.startImage)
    pinned.startImage = await pin(request.startImage, false, prior?.startImage);
  for (const field of ["referenceImages", "referenceAudios"] as const) {
    const urls = request[field];
    if (!urls?.length) continue;
    const results: string[] = [];
    for (const [index, url] of urls.entries())
      results.push(await pin(url, field === "referenceAudios", prior?.[field]?.[index]));
    pinned[field] = results;
  }
  return pinned;
}

export function readMuseAssets(
  request: GenerateVideoTaskRequest,
  spec: GenerationExecutionSpec | null,
) {
  const input = spec?.input;
  const isApimart = spec?.adapterKind === "apimart-video";
  const isFal = spec?.adapterKind === "fal-video";
  const images = isApimart
    ? input?.first_frame_image !== undefined
      ? [input.first_frame_image]
      : input?.image_urls
    : spec?.endpoint === MUSE_VIDEO_2_ENDPOINTS.image
      ? [input?.image_url]
      : input?.reference_image_urls;
  function snapshot(value: unknown): string {
    if (
      (!isApimart && !isFal) ||
      typeof value !== "string" ||
      !/\/generation-prepared\/muse\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.(jpg|png|mp3|wav|ogg|m4a|aac|webm)$/.test(
        value,
      )
    )
      changedClip();
    return value;
  }
  const audio = isApimart ? input?.audio_urls : input?.reference_audio_urls;
  const image = (url: string, index: number) =>
    isMutableMuseImage(url) ? snapshot(Array.isArray(images) ? images[index] : undefined) : url;
  return {
    ...request,
    ...(request.startImage && { startImage: image(request.startImage, 0) }),
    ...(request.referenceImages?.length && { referenceImages: request.referenceImages.map(image) }),
    ...(request.referenceAudios?.length && {
      referenceAudios: request.referenceAudios.map((_, i) =>
        snapshot(Array.isArray(audio) ? audio[i] : undefined),
      ),
    }),
  };
}
