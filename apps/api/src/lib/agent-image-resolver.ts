import { prepareImage } from "./image-processing";
import { appLogger } from "./logger";
import { assertMediaResourceAccess, mediaResourceKey } from "./media-resource-access";
import { readR2Bytes } from "./r2";
import { isSelfHostLocalMediaUrl } from "./resolve-upstream-media-url";

const MAX_AGENT_IMAGE_SOURCE_BYTES = 50 * 1024 * 1024;
const MAX_AGENT_INLINE_IMAGE_BYTES = 32 * 1024 * 1024;
const VISION_CACHE_TTL_MS = 5 * 60 * 1000;
const VISION_CACHE_MAX_ENTRIES = 24;
const VISION_CACHE_MAX_BYTES = 24 * 1024 * 1024;

interface CachedVisionImage {
  dataUrl: string;
  byteSize: number;
  expiresAt: number;
}

const visionImageCache = new Map<string, CachedVisionImage>();
let visionCacheBytes = 0;

export function clearAgentImageResolverCache(): void {
  visionImageCache.clear();
  visionCacheBytes = 0;
}

function getCachedVisionImage(key: string): string | null {
  const entry = visionImageCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    visionImageCache.delete(key);
    visionCacheBytes -= entry.byteSize;
    return null;
  }
  // Refresh LRU order.
  visionImageCache.delete(key);
  visionImageCache.set(key, entry);
  return entry.dataUrl;
}

function setCachedVisionImage(key: string, dataUrl: string): void {
  const byteSize = dataUrl.length;
  if (byteSize > VISION_CACHE_MAX_BYTES / 2) return;
  const existing = visionImageCache.get(key);
  if (existing) {
    visionCacheBytes -= existing.byteSize;
    visionImageCache.delete(key);
  }
  while (
    visionImageCache.size >= VISION_CACHE_MAX_ENTRIES ||
    visionCacheBytes + byteSize > VISION_CACHE_MAX_BYTES
  ) {
    const oldest = visionImageCache.entries().next().value;
    if (!oldest) break;
    visionImageCache.delete(oldest[0]);
    visionCacheBytes -= oldest[1].byteSize;
  }
  visionImageCache.set(key, {
    dataUrl,
    byteSize,
    expiresAt: Date.now() + VISION_CACHE_TTL_MS,
  });
  visionCacheBytes += byteSize;
}

const imageLogger = appLogger.child({ component: "agent-image-resolver" });
type ResolutionStage = "authorize" | "read" | "prepare" | "encode";

export async function resolveAgentImageDataUrl(
  userId: string,
  url: string,
  signal?: AbortSignal,
  requestId?: string,
): Promise<string> {
  const startedAt = performance.now();
  const stageDurationsMs: Partial<Record<ResolutionStage, number>> = {};
  let stage: ResolutionStage = "authorize";
  let stageStartedAt = startedAt;
  let sourceBytes: number | undefined;
  let preparedBytes: number | undefined;
  let reason: string | undefined;
  const advanceStage = (next: ResolutionStage) => {
    stageDurationsMs[stage] = Math.round(performance.now() - stageStartedAt);
    stageStartedAt = performance.now();
    return next;
  };
  try {
    signal?.throwIfAborted();
    await assertMediaResourceAccess(userId, [url]);
    signal?.throwIfAborted();
    const key = mediaResourceKey(url);
    const cached = getCachedVisionImage(key);
    if (cached) {
      preparedBytes = cached.length;
      return cached;
    }
    stage = advanceStage("read");
    const bytes = await readR2Bytes(key, MAX_AGENT_IMAGE_SOURCE_BYTES, signal);
    sourceBytes = bytes.length;
    signal?.throwIfAborted();
    stage = advanceStage("prepare");
    const image = await prepareImage(
      bytes,
      isSelfHostLocalMediaUrl(url)
        ? { format: "jpeg-or-png", resizeMaxDimension: 2048, maxBytes: 3 * 1024 * 1024 }
        : { resizeMaxDimension: 2560 },
    );
    preparedBytes = image.data.length;
    signal?.throwIfAborted();
    if (preparedBytes > MAX_AGENT_INLINE_IMAGE_BYTES) {
      reason = "size_bound";
      throw new Error("Prepared image exceeds size limit");
    }
    stage = advanceStage("encode");
    const dataUrl = `data:${image.mimeType};base64,${image.data.toString("base64")}`;
    setCachedVisionImage(key, dataUrl);
    return dataUrl;
  } catch (error) {
    if (signal?.aborted || (error instanceof Error && error.name === "AbortError")) {
      reason = "aborted";
    } else if (stage === "read" && error instanceof Error && error.name === "TimeoutError") {
      reason = "read_timeout";
    } else if (error instanceof Error && error.message === "Uploaded image exceeds size limit") {
      reason = "size_bound";
    } else if (!reason) {
      reason = { authorize: "access", read: "read", prepare: "decode", encode: "encode" }[stage];
    }
    throw error;
  } finally {
    stageDurationsMs[stage] = Math.round(performance.now() - stageStartedAt);
    const details = {
      requestId,
      stage,
      reason,
      sourceBytes,
      preparedBytes,
      durationMs: Math.round(performance.now() - startedAt),
      stageDurationsMs,
    };
    if (reason) imageLogger.warn(details, "Agent image resolution failed");
    else imageLogger.info(details, "Agent image resolved");
  }
}
