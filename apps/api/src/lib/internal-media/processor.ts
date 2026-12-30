import { createHash } from "node:crypto";
import {
  convertBinaryInpaintMask,
  convertInpaintMask,
  normalizeForModeration,
  normalizeImageToPng,
  prepareImage,
  prepareNanoBanana3InpaintBase,
  trimTransparentSubjectPng,
} from "../image-processing";
import { compositeLogo } from "../logo-composition";
import {
  deleteFromR2,
  deleteManyFromR2,
  headR2Object,
  type R2HeadObjectResult,
  type UploadOptions,
  type UploadResult,
  uploadToR2,
} from "../r2";
import {
  type LogoPreviewRequest,
  logoPreviewRequestSchema,
  MAX_LOGO_REVIEW_BYTES,
  type MaterializeArtifact,
  type MaterializeMetadata,
  type MaterializeOutput,
  type MaterializeRequest,
  type MaterializeResponse,
  materializeArtifactSchema,
  materializeMetadataSchema,
  materializeRequestSchema,
  materializeResponseSchema,
  type ReviewPreviewRequest,
  reviewPreviewRequestSchema,
  type VideoCoverArtifact,
  videoMimeTypeSchema,
} from "./contracts";
import { renderDeliverable } from "./deliverable-render";
import { renderLayerToPng } from "./layer-render";
import {
  createResultKey,
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  DEFAULT_MATERIALIZATION_TIMEOUT_MS,
  DEFAULT_MAX_DOWNLOAD_BYTES,
  DEFAULT_MAX_OUTPUT_BYTES,
  DEFAULT_MEDIA_SOURCE_ALLOWLIST,
  DEFAULT_VIDEO_PROBE_TIMEOUT_MS,
  MAX_REDIRECTS,
  sortOutputs,
  validateSourceUrl,
} from "./policy";
import { renderVideoCoverFrame } from "./video-cover";
import {
  probeVideoBytes,
  probeVideoFile,
  type VideoProbe,
  VideoProbeTimeoutError,
} from "./video-probe";

export type FetchImplementation = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type InternalMediaR2 = {
  head(key: string): Promise<R2HeadObjectResult | null>;
  upload(options: UploadOptions): Promise<UploadResult>;
  delete?(key: string): Promise<void>;
  deleteMany?(keys: readonly string[]): Promise<void>;
};

export type InternalMediaDeps = {
  fetchImpl?: FetchImplementation;
  r2?: InternalMediaR2;
  videoProbe?: VideoProbe;
  allowlist?: readonly string[];
  maxDownloadBytes?: number;
  maxOutputBytes?: number;
  downloadTimeoutMs?: number;
  videoProbeTimeoutMs?: number;
};

export class InternalMediaError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409 | 413 | 422 | 504 = 400,
  ) {
    super(message);
    this.name = "InternalMediaError";
  }
}

const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const MAX_CONCURRENT_OUTPUTS = 4;

const defaultR2: InternalMediaR2 = {
  head: headR2Object,
  upload: uploadToR2,
  delete: deleteFromR2,
  deleteMany: deleteManyFromR2,
};

function remainingTime(deadlineAt: number): number {
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) throw new InternalMediaError("media materialization timed out", 504);
  return remaining;
}

function clampDeadline(requested?: number): number {
  return Math.min(requested ?? Infinity, Date.now() + DEFAULT_MATERIALIZATION_TIMEOUT_MS);
}

function canonicalContentType(value: string | null | undefined): string | undefined {
  const contentType = value?.split(";", 1)[0]?.trim().toLowerCase();
  return contentType || undefined;
}

function providerVideoContentType(response: Response): string {
  const contentType = canonicalContentType(response.headers.get("content-type"));
  if (!contentType || !videoMimeTypeSchema.safeParse(contentType).success) {
    throw new InternalMediaError("provider returned an unsupported video content type", 400);
  }
  return contentType;
}

async function readWebBody(
  body: ReadableStream<Uint8Array>,
  limit: number,
  signal?: AbortSignal,
  expectedBytes = 0,
): Promise<Buffer> {
  const reader = body.getReader();
  let bytes = Buffer.allocUnsafeSlow(Math.min(expectedBytes, limit));
  let total = 0;
  const cancelOnAbort = () => {
    void reader.cancel("source download timed out").catch(() => undefined);
  };
  signal?.addEventListener("abort", cancelOnAbort, { once: true });
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      const start = total;
      total += next.value.byteLength;
      if (total > limit) {
        await reader.cancel("download exceeds limit");
        throw new InternalMediaError("download exceeds configured limit", 413);
      }
      if (total > bytes.byteLength) {
        const larger = Buffer.allocUnsafeSlow(Math.min(limit, Math.max(total, 2 * start)));
        bytes.copy(larger, 0, 0, start);
        bytes = larger;
      }
      bytes.set(next.value, start);
    }
    return bytes.subarray(0, total);
  } finally {
    signal?.removeEventListener("abort", cancelOnAbort);
    reader.releaseLock();
  }
}

async function fetchWithTimeout<T>(
  fetchImpl: FetchImplementation,
  url: URL,
  timeoutMs: number,
  consume: (response: Response, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  let response: Response | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
      reject(new InternalMediaError("source download timed out", 504));
    }, timeoutMs);
  });
  const operation = (async () => {
    response = await fetchImpl(url, {
      redirect: "manual",
      signal: controller.signal,
    });
    return consume(response, controller.signal);
  })();
  try {
    return await Promise.race([operation, timeout]);
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === "AbortError")) {
      throw new InternalMediaError("source download timed out", 504);
    }
    throw error;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    controller.abort();
    if (timedOut && response?.body) {
      await response.body.cancel("source download timed out").catch(() => undefined);
    }
  }
}

export async function fetchSourceBytes(
  sourceUrl: string,
  mediaType: "image" | "video",
  options: {
    allowlist: readonly string[];
    deadlineAt: number;
    downloadTimeoutMs: number;
    maxDownloadBytes: number;
    fetchImpl: FetchImplementation;
  },
): Promise<{ bytes: Buffer; mimeType?: string }> {
  type SourceResult =
    | { kind: "redirect"; url: URL }
    | { kind: "source"; bytes: Buffer; mimeType?: string };

  let url = validateSourceUrl(sourceUrl, options.allowlist);
  const downloadDeadline = Math.min(Date.now() + options.downloadTimeoutMs, options.deadlineAt);
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const result = await fetchWithTimeout<SourceResult>(
      options.fetchImpl,
      url,
      remainingTime(downloadDeadline),
      async (response, signal) => {
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          await response.body?.cancel();
          if (!location || redirect === MAX_REDIRECTS) {
            throw new InternalMediaError("source redirect limit exceeded", 400);
          }
          return {
            kind: "redirect",
            url: validateSourceUrl(new URL(location, url).toString(), options.allowlist),
          };
        }
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw new InternalMediaError(`source download failed: ${response.status}`, 400);
        }
        const contentLength = response.headers.get("content-length");
        if (
          contentLength &&
          (!/^\d+$/.test(contentLength) || Number(contentLength) > options.maxDownloadBytes)
        ) {
          await response.body.cancel("source exceeds configured size limit");
          throw new InternalMediaError("source exceeds configured size limit", 413);
        }
        let mimeType: string | undefined;
        try {
          mimeType = mediaType === "video" ? providerVideoContentType(response) : undefined;
        } catch (error) {
          await response.body.cancel("unsupported source content type");
          throw error;
        }
        return {
          kind: "source",
          bytes: await readWebBody(
            response.body,
            options.maxDownloadBytes,
            signal,
            Number(contentLength ?? 0),
          ),
          ...(mimeType ? { mimeType } : {}),
        };
      },
    );
    if (result.kind === "redirect") {
      url = result.url;
      continue;
    }
    return result;
  }
  throw new InternalMediaError("source redirect limit exceeded", 400);
}

function artifactFromHead(object: R2HeadObjectResult, key: string): MaterializeArtifact {
  const custom = object.metadata ?? {};
  if (custom["materialization-version"] !== "1") {
    throw new InternalMediaError(
      `existing R2 object has invalid materialization metadata: ${key}`,
      422,
    );
  }
  const rawDuration = custom.duration;
  const duration =
    rawDuration === undefined
      ? undefined
      : rawDuration.trim() === ""
        ? Number.NaN
        : Number(rawDuration);
  const rawTrimmedBbox = custom["trimmed-bbox"];
  const rawEmptyAlpha = custom["empty-alpha"];
  try {
    const trimmedBbox =
      rawTrimmedBbox === undefined ? undefined : (JSON.parse(rawTrimmedBbox) as unknown);
    let emptyAlpha: boolean | undefined;
    if (rawEmptyAlpha !== undefined) {
      if (rawEmptyAlpha === "true") emptyAlpha = true;
      else if (rawEmptyAlpha === "false") emptyAlpha = false;
      else throw new Error("invalid empty-alpha metadata");
    }
    const metadata = materializeMetadataSchema.parse({
      mediaType: custom["media-type"],
      mimeType: canonicalContentType(object.contentType),
      width: Number(custom.width),
      height: Number(custom.height),
      ...(duration === undefined ? {} : { duration }),
      ...(trimmedBbox === undefined ? {} : { trimmedBbox }),
      ...(emptyAlpha === undefined ? {} : { emptyAlpha }),
    });
    return materializeArtifactSchema.parse({
      ...metadata,
      r2Key: key,
      fileSize: object.size,
    });
  } catch {
    throw new InternalMediaError(
      `existing R2 object has invalid materialization metadata: ${key}`,
      422,
    );
  }
}

function metadataMatches(existing: MaterializeArtifact, requested: MaterializeMetadata): boolean {
  if (
    existing.mediaType !== requested.mediaType ||
    existing.mimeType !== requested.mimeType ||
    existing.width !== requested.width ||
    existing.height !== requested.height
  ) {
    return false;
  }
  if (requested.mediaType === "image") {
    if (existing.mediaType !== "image") return false;
    if (existing.emptyAlpha !== requested.emptyAlpha) return false;
    if (requested.trimmedBbox === undefined && existing.trimmedBbox === undefined) return true;
    if (!requested.trimmedBbox || !existing.trimmedBbox) return false;
    return (
      existing.trimmedBbox.x === requested.trimmedBbox.x &&
      existing.trimmedBbox.y === requested.trimmedBbox.y &&
      existing.trimmedBbox.w === requested.trimmedBbox.w &&
      existing.trimmedBbox.h === requested.trimmedBbox.h
    );
  }
  return (
    requested.duration === undefined ||
    (existing.mediaType === "video" && existing.duration === requested.duration)
  );
}

function customMetadataFromMetadata(metadata: MaterializeMetadata): Record<string, string> {
  const custom: Record<string, string> = {
    "materialization-version": "1",
    "media-type": metadata.mediaType,
    height: String(metadata.height),
    width: String(metadata.width),
  };
  if (metadata.mediaType === "video" && metadata.duration !== undefined) {
    custom.duration = String(metadata.duration);
  }
  if (metadata.mediaType === "image" && metadata.trimmedBbox !== undefined) {
    custom["trimmed-bbox"] = JSON.stringify(metadata.trimmedBbox);
  }
  if (metadata.mediaType === "image" && metadata.emptyAlpha !== undefined) {
    custom["empty-alpha"] = metadata.emptyAlpha ? "true" : "false";
  }
  return custom;
}

async function putConditionalVerified(
  r2: InternalMediaR2,
  key: string,
  bytes: Buffer,
  metadata: MaterializeMetadata,
  sha256Hex?: string,
): Promise<void> {
  const uploaded = await r2.upload({
    key,
    data: bytes,
    contentType: metadata.mimeType,
    cacheControl: IMMUTABLE_CACHE_CONTROL,
    onlyIfAbsent: true,
    metadata: customMetadataFromMetadata(metadata),
    ...(sha256Hex ? { sha256Hex } : {}),
  });
  if (uploaded.created !== false) return;

  const existingHead = await r2.head(key);
  if (!existingHead) {
    throw new InternalMediaError("existing object does not match materialization metadata", 409);
  }
  const existing = artifactFromHead(existingHead, key);
  if (!metadataMatches(existing, metadata) || existing.fileSize !== bytes.byteLength) {
    throw new InternalMediaError("existing object does not match materialization metadata", 409);
  }
}

async function renderProtected(
  base: Buffer,
  recipe: Pick<Extract<MaterializeOutput, { mediaType: "image" }>, "exactLogo" | "render">,
  read: (url: string) => Promise<Buffer>,
) {
  if (recipe.render && !recipe.exactLogo) {
    return renderDeliverable(
      base,
      recipe.render,
      recipe.render.overlayUrl ? await read(recipe.render.overlayUrl) : undefined,
    );
  }
  if (!recipe.exactLogo || recipe.render) {
    throw new InternalMediaError("Expected one registered composition", 400);
  }
  return compositeLogo(base, await read(recipe.exactLogo.logoUrl), recipe.exactLogo);
}

export async function processReviewPreview(
  input: unknown,
  deps: InternalMediaDeps = {},
): Promise<Buffer> {
  const request: ReviewPreviewRequest = reviewPreviewRequestSchema.parse(input);
  const deadlineAt = clampDeadline(request.deadlineAt);
  const allowlist = deps.allowlist ?? DEFAULT_MEDIA_SOURCE_ALLOWLIST;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const maxDownloadBytes = deps.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
  const downloadTimeoutMs = deps.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;

  const base = await fetchSourceBytes(request.sourceUrl, "image", {
    allowlist,
    deadlineAt,
    downloadTimeoutMs,
    maxDownloadBytes,
    fetchImpl,
  });
  const jpeg = await normalizeForModeration(base.bytes);
  if (jpeg.length > MAX_LOGO_REVIEW_BYTES) {
    throw new InternalMediaError("moderation image exceeds limit", 413);
  }
  remainingTime(deadlineAt);
  return jpeg;
}

export async function processLogoPreview(
  input: unknown,
  deps: InternalMediaDeps = {},
): Promise<{ jpeg: Buffer; sha256: string }> {
  const request: LogoPreviewRequest = logoPreviewRequestSchema.parse(input);
  const deadlineAt = clampDeadline(request.deadlineAt);
  const allowlist = deps.allowlist ?? DEFAULT_MEDIA_SOURCE_ALLOWLIST;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const maxDownloadBytes = deps.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
  const maxOutputBytes = deps.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const downloadTimeoutMs = deps.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;

  const fetchImage = async (url: string) =>
    (
      await fetchSourceBytes(url, "image", {
        allowlist,
        deadlineAt,
        downloadTimeoutMs,
        maxDownloadBytes,
        fetchImpl,
      })
    ).bytes;

  const baseBytes = await fetchImage(request.sourceUrl);
  const png = await renderProtected(baseBytes, request, fetchImage);
  if (png.data.length > maxOutputBytes) {
    throw new InternalMediaError("composed image exceeds output limit", 413);
  }
  const jpeg = await normalizeForModeration(png.data);
  if (jpeg.length > MAX_LOGO_REVIEW_BYTES) {
    throw new InternalMediaError("moderation image exceeds limit", 413);
  }
  remainingTime(deadlineAt);
  return {
    jpeg,
    sha256: createHash("sha256").update(png.data).digest("hex"),
  };
}

async function materializeImageOutput(
  output: Extract<MaterializeOutput, { mediaType: "image" }>,
  r2Key: string,
  options: {
    allowlist: readonly string[];
    deadlineAt: number;
    downloadTimeoutMs: number;
    maxDownloadBytes: number;
    maxOutputBytes: number;
    fetchImpl: FetchImplementation;
    r2: InternalMediaR2;
  },
): Promise<MaterializeArtifact> {
  const existingHead = await options.r2.head(r2Key);
  if (existingHead) {
    const existing = artifactFromHead(existingHead, r2Key);
    if (existing.fileSize > options.maxOutputBytes) {
      throw new InternalMediaError(`existing R2 object exceeds output limit: ${r2Key}`, 413);
    }
    if (existing.mediaType !== "image") {
      throw new InternalMediaError(`existing R2 object does not match request: ${r2Key}`, 409);
    }
    return existing;
  }
  remainingTime(options.deadlineAt);

  let processed: Awaited<ReturnType<typeof prepareImage>>;
  let trimmedBbox: { x: number; y: number; w: number; h: number } | undefined;
  let emptyAlpha: boolean | undefined;
  if (output.layerRender) {
    processed = { ...(await renderLayerToPng(output.layerRender)), mimeType: "image/png" };
  } else {
    if (!output.sourceUrl) throw new InternalMediaError("source URL is required for download", 400);
    const fetchImage = async (url: string) =>
      (
        await fetchSourceBytes(url, "image", {
          allowlist: options.allowlist,
          deadlineAt: options.deadlineAt,
          downloadTimeoutMs: options.downloadTimeoutMs,
          maxDownloadBytes: options.maxDownloadBytes,
          fetchImpl: options.fetchImpl,
        })
      ).bytes;

    const sourceBytes = await fetchImage(output.sourceUrl);
    remainingTime(options.deadlineAt);

    if (output.imageFormat === "logo-png") {
      processed = await renderProtected(sourceBytes, output, fetchImage);
      const actualSha = createHash("sha256").update(processed.data).digest("hex");
      if (actualSha !== output.reviewedSha256) {
        throw new InternalMediaError("composed image changed after moderation", 409);
      }
    } else if (output.maskDimensions) {
      processed =
        output.maskConvention === "binary-white-on-black"
          ? await convertBinaryInpaintMask(sourceBytes, output.maskDimensions)
          : {
              ...(await convertInpaintMask(sourceBytes, output.maskDimensions)),
              mimeType: "image/png",
            };
    } else if (output.imageFormat === "nb3-inpaint-base") {
      processed = await prepareNanoBanana3InpaintBase(sourceBytes);
    } else if (output.trimAlphaSubject) {
      const trimmed = await trimTransparentSubjectPng(sourceBytes);
      processed = trimmed;
      trimmedBbox = trimmed.trimmedBbox;
      emptyAlpha = trimmed.emptyAlpha;
    } else if (output.imageFormat === undefined) {
      processed = {
        ...(await normalizeImageToPng(sourceBytes, output.resizeMaxDimension)),
        mimeType: "image/png",
      };
    } else {
      processed = await prepareImage(sourceBytes, {
        format: output.imageFormat,
        resizeMaxDimension: output.resizeMaxDimension,
        maxBytes: output.maxBytes,
      });
    }
  }

  if (processed.info.size > options.maxOutputBytes) {
    throw new InternalMediaError("normalized image exceeds configured size limit", 413);
  }
  const width = processed.info.width;
  const height = processed.info.height;
  if (!width || !height) throw new InternalMediaError("normalized image has no dimensions", 400);

  const metadata: MaterializeMetadata = {
    mediaType: "image",
    mimeType: processed.mimeType,
    width,
    height,
    ...(trimmedBbox ? { trimmedBbox } : {}),
    ...(emptyAlpha !== undefined ? { emptyAlpha } : {}),
  };
  await putConditionalVerified(options.r2, r2Key, processed.data, metadata, output.reviewedSha256);

  return materializeArtifactSchema.parse({
    r2Key,
    mediaType: "image",
    mimeType: processed.mimeType,
    width,
    height,
    fileSize: processed.info.size,
    ...(trimmedBbox ? { trimmedBbox } : {}),
    ...(emptyAlpha !== undefined ? { emptyAlpha } : {}),
  });
}

async function materializeVideoCover(
  coverR2Key: string,
  bytes: Uint8Array,
  duration: number | undefined,
  deadlineAt: number,
  r2: InternalMediaR2,
): Promise<VideoCoverArtifact | null> {
  const timeoutMs = Math.min(20_000, deadlineAt - Date.now());
  if (timeoutMs <= 0) return null;
  const cover = await renderVideoCoverFrame(bytes, duration, timeoutMs);
  if (!cover) return null;
  try {
    await putConditionalVerified(r2, coverR2Key, cover.data, {
      mediaType: "image",
      mimeType: "image/webp",
      width: cover.width,
      height: cover.height,
    });
    return {
      r2Key: coverR2Key,
      mediaType: "image",
      width: cover.width,
      height: cover.height,
      fileSize: cover.data.byteLength,
      mimeType: cover.mimeType,
    };
  } catch {
    return null;
  }
}

async function materializeVideoOutput(
  output: Extract<MaterializeOutput, { mediaType: "video" }>,
  r2Key: string,
  purpose: "result" | "input",
  options: {
    allowlist: readonly string[];
    deadlineAt: number;
    downloadTimeoutMs: number;
    videoProbeTimeoutMs: number;
    maxDownloadBytes: number;
    maxOutputBytes: number;
    fetchImpl: FetchImplementation;
    r2: InternalMediaR2;
    videoProbe: VideoProbe;
  },
): Promise<MaterializeArtifact> {
  const existingHead = await options.r2.head(r2Key);
  if (existingHead) {
    const existing = artifactFromHead(existingHead, r2Key);
    if (existing.fileSize > options.maxOutputBytes) {
      throw new InternalMediaError(`existing R2 object exceeds output limit: ${r2Key}`, 413);
    }
    if (existing.mediaType !== "video") {
      throw new InternalMediaError(`existing R2 object does not match request: ${r2Key}`, 409);
    }
    if (purpose === "result") {
      const coverKey = `${r2Key}_cover.webp`;
      const coverHead = await options.r2.head(coverKey).catch(() => null);
      if (coverHead) {
        try {
          const cover = artifactFromHead(coverHead, coverKey);
          if (
            cover.mediaType === "image" &&
            cover.mimeType === "image/webp" &&
            cover.fileSize <= options.maxOutputBytes
          ) {
            return {
              ...existing,
              cover: {
                r2Key: coverKey,
                mediaType: "image",
                width: cover.width,
                height: cover.height,
                fileSize: cover.fileSize,
                mimeType: "image/webp",
              },
            };
          }
        } catch {
          // A damaged cover must never block the video artifact.
        }
      }
    }
    return existing;
  }
  remainingTime(options.deadlineAt);

  const source = await fetchSourceBytes(output.sourceUrl, "video", {
    allowlist: options.allowlist,
    deadlineAt: options.deadlineAt,
    downloadTimeoutMs: options.downloadTimeoutMs,
    maxDownloadBytes: options.maxDownloadBytes,
    fetchImpl: options.fetchImpl,
  });
  if (!source.mimeType) {
    throw new InternalMediaError("provider returned no video content type", 400);
  }
  if (source.bytes.byteLength > options.maxOutputBytes) {
    throw new InternalMediaError("passthrough video exceeds configured output limit", 413);
  }
  const probed = await probeVideoBytes(
    source.bytes,
    Math.min(options.videoProbeTimeoutMs, remainingTime(options.deadlineAt)),
    options.videoProbe,
  );
  const metadata = materializeMetadataSchema.parse({
    mediaType: "video",
    mimeType: source.mimeType,
    width: probed.width,
    height: probed.height,
    ...(probed.duration === undefined ? {} : { duration: probed.duration }),
  });

  await putConditionalVerified(options.r2, r2Key, source.bytes, metadata);

  const saved = materializeArtifactSchema.parse({
    r2Key,
    mediaType: "video",
    mimeType: source.mimeType,
    width: probed.width,
    height: probed.height,
    fileSize: source.bytes.byteLength,
    ...(probed.duration === undefined ? {} : { duration: probed.duration }),
  });
  if (purpose !== "result" || saved.mediaType !== "video") return saved;
  const cover = await materializeVideoCover(
    `${r2Key}_cover.webp`,
    source.bytes,
    probed.duration,
    options.deadlineAt,
    options.r2,
  );
  return cover ? { ...saved, cover } : saved;
}

async function deleteKeysBestEffort(r2: InternalMediaR2, keys: readonly string[]): Promise<void> {
  if (keys.length === 0) return;
  if (r2.deleteMany) {
    try {
      await r2.deleteMany(keys);
      return;
    } catch (batchErr) {
      console.error("[Internal Media] Batch cleanup failed, falling back:", batchErr);
    }
  }
  if (r2.delete) {
    const del = r2.delete;
    await Promise.allSettled(keys.map((key) => del(key)));
  }
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let failed = false;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = await worker(items[index]!);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  });
  const settled = await Promise.allSettled(runners);
  const rejected = settled.find(
    (outcome): outcome is PromiseRejectedResult => outcome.status === "rejected",
  );
  if (rejected) throw rejected.reason;
  return results;
}

export async function processMaterializeRequest(
  input: unknown,
  deps: InternalMediaDeps = {},
): Promise<MaterializeResponse> {
  const request: MaterializeRequest = materializeRequestSchema.parse(input);
  const deadlineAt = clampDeadline(request.deadlineAt);
  const allowlist = deps.allowlist ?? DEFAULT_MEDIA_SOURCE_ALLOWLIST;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;
  const r2 = deps.r2 ?? defaultR2;
  const videoProbe = deps.videoProbe ?? probeVideoFile;
  const maxDownloadBytes = deps.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
  const maxOutputBytes = deps.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const downloadTimeoutMs = deps.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;
  const videoProbeTimeoutMs = deps.videoProbeTimeoutMs ?? DEFAULT_VIDEO_PROBE_TIMEOUT_MS;

  const sorted = sortOutputs(request.outputs);
  for (const output of sorted) {
    if (output.mediaType === "image" && output.render?.overlayUrl) {
      validateSourceUrl(output.render.overlayUrl, allowlist);
    }
    if (output.mediaType === "image" && output.exactLogo) {
      validateSourceUrl(output.exactLogo.logoUrl, allowlist);
    }
    if (output.sourceUrl) validateSourceUrl(output.sourceUrl, allowlist);
    if (output.mediaType === "image" && output.maskDimensions && request.purpose !== "input") {
      throw new InternalMediaError("mask conversion is only supported for task inputs", 400);
    }
  }

  remainingTime(deadlineAt);
  const createdKeys = new Set<string>();
  const trackedR2: InternalMediaR2 = {
    ...r2,
    async upload(options) {
      const result = await r2.upload(options);
      if (result.created === true) {
        createdKeys.add(options.key);
      }
      return result;
    },
  };
  let artifacts: MaterializeArtifact[];
  try {
    artifacts = await mapWithConcurrency(sorted, MAX_CONCURRENT_OUTPUTS, async (output) => {
      remainingTime(deadlineAt);
      const r2Key = createResultKey(
        request.taskId,
        request.attemptId,
        output.index,
        request.purpose,
      );
      if (output.mediaType === "video") {
        return materializeVideoOutput(output, r2Key, request.purpose, {
          allowlist,
          deadlineAt,
          downloadTimeoutMs,
          videoProbeTimeoutMs,
          maxDownloadBytes,
          maxOutputBytes,
          fetchImpl,
          r2: trackedR2,
          videoProbe,
        });
      }
      return materializeImageOutput(output, r2Key, {
        allowlist,
        deadlineAt,
        downloadTimeoutMs,
        maxDownloadBytes,
        maxOutputBytes,
        fetchImpl,
        r2: trackedR2,
      });
    });
  } catch (error) {
    await deleteKeysBestEffort(r2, [...createdKeys]);
    throw error;
  }

  remainingTime(deadlineAt);
  return materializeResponseSchema.parse({ status: "succeeded", artifacts });
}

export function internalMediaErrorStatus(error: unknown): 400 | 409 | 413 | 422 | 504 {
  if (error instanceof InternalMediaError) return error.status;
  if (error instanceof VideoProbeTimeoutError) return 504;
  if (error instanceof SyntaxError) return 400;
  return 400;
}
