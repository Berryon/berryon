import { isMediaCdnHost, magi2ReferenceMediaByteLimit } from "@repo/shared";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { getCurrentUserId } from "@/lib/auth-client";
import { loadCdnImage } from "@/lib/cdn-image";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { shrinkImageForUpload } from "@/lib/image-upload-shrink";
import { isMarketingToolImageContentType } from "@/lib/marketing-tool-client";

const MARKETING_UPLOAD_MARKER = "/marketing-tools/uploads/";

export interface LocalImageMetadata {
  width: number;
  height: number;
  mimeType: string;
  fileSize: number;
}

export interface StudioUploadSchedulerOptions {
  maxConcurrent?: number;
  maxPresignsPerSecond?: number;
  secondWindowMs?: number;
  maxPresignsPerMinute?: number;
  minuteWindowMs?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface StudioUploadSchedulerContext {
  signal?: AbortSignal;
  acquirePresignSlot: () => Promise<void>;
}

function createAbortError(): Error {
  return Object.assign(new Error("Upload aborted"), { name: "AbortError" });
}

export function isAbortUploadError(error: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      error instanceof DOMException &&
      error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

export function isRetryableStudioUploadError(error: unknown): boolean {
  if (isAbortUploadError(error)) return false;
  if (error instanceof ApiError) {
    if (/hourly upload limit/i.test(error.message)) return false;
    return (
      error.status === 429 ||
      error.status === 408 ||
      error.code === "RATE_LIMITED" ||
      (typeof error.status === "number" && error.status >= 500) ||
      /rate limit/i.test(error.message)
    );
  }
  return error instanceof TypeError;
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(createAbortError());
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(createAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function defaultAbortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortError());
  return new Promise<void>((resolve, reject) => {
    const timer = globalThis.setTimeout(
      () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      },
      Math.max(0, ms),
    );
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(createAbortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function createStudioUploadScheduler(options: StudioUploadSchedulerOptions = {}) {
  const maxConcurrent = options.maxConcurrent ?? 3;
  const maxPresignsPerSecond = options.maxPresignsPerSecond ?? 4;
  const secondWindowMs = options.secondWindowMs ?? 1100;
  const maxPresignsPerMinute = options.maxPresignsPerMinute ?? 36;
  const minuteWindowMs = options.minuteWindowMs ?? 60_500;
  const maxRetries = options.maxRetries ?? 3;
  const baseRetryDelayMs = options.baseRetryDelayMs ?? 1150;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? defaultAbortableSleep;

  let activeCount = 0;
  const waiters: Array<{ start: () => void; cancel: () => void }> = [];
  const presignTimestamps: number[] = [];
  let presignChain: Promise<void> = Promise.resolve();

  const acquireConcurrency = (signal?: AbortSignal): Promise<void> => {
    if (signal?.aborted) return Promise.reject(createAbortError());
    if (activeCount < maxConcurrent) {
      activeCount += 1;
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const entry = {
        start: () => {
          signal?.removeEventListener("abort", onAbort);
          resolve();
        },
        cancel: () => {
          signal?.removeEventListener("abort", onAbort);
          reject(createAbortError());
        },
      };
      const onAbort = () => {
        const idx = waiters.indexOf(entry);
        if (idx >= 0) waiters.splice(idx, 1);
        entry.cancel();
      };
      waiters.push(entry);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  };

  const releaseConcurrency = () => {
    while (waiters.length > 0) {
      const next = waiters.shift();
      if (next) {
        next.start();
        return;
      }
    }
    activeCount = Math.max(0, activeCount - 1);
  };

  const acquirePresignSlot = (signal?: AbortSignal): Promise<void> => {
    const task = presignChain.then(async () => {
      while (true) {
        if (signal?.aborted) throw createAbortError();
        const currentNow = now();
        while (
          presignTimestamps.length > 0 &&
          (presignTimestamps[0] ?? 0) <= currentNow - minuteWindowMs
        ) {
          presignTimestamps.shift();
        }
        const secondStart = currentNow - secondWindowMs;
        const secondTimestamps = presignTimestamps.filter((ts) => ts > secondStart);
        let waitMs = 0;
        if (secondTimestamps.length >= maxPresignsPerSecond) {
          const oldestInSecond = secondTimestamps[0] ?? currentNow;
          waitMs = Math.max(waitMs, oldestInSecond + secondWindowMs - currentNow);
        }
        if (presignTimestamps.length >= maxPresignsPerMinute) {
          const oldestInMinute = presignTimestamps[0] ?? currentNow;
          waitMs = Math.max(waitMs, oldestInMinute + minuteWindowMs - currentNow);
        }
        if (waitMs <= 0) {
          presignTimestamps.push(now());
          return;
        }
        await sleep(waitMs, signal);
      }
    });
    presignChain = task.then(
      () => undefined,
      () => undefined,
    );
    return raceWithAbort(task, signal);
  };

  const run = async <T>(
    task: (ctx: StudioUploadSchedulerContext) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> => {
    await acquireConcurrency(signal);
    try {
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        if (signal?.aborted) throw createAbortError();
        try {
          return await task({
            signal,
            acquirePresignSlot: () => acquirePresignSlot(signal),
          });
        } catch (error) {
          if (!isRetryableStudioUploadError(error) || attempt >= maxRetries || signal?.aborted) {
            throw error;
          }
          await sleep(baseRetryDelayMs * (attempt + 1), signal);
        }
      }
      throw new Error("Upload retry attempts exhausted");
    } finally {
      releaseConcurrency();
    }
  };

  return { run };
}

function assertMarketingOwner(owner?: string) {
  if (owner && owner !== getCurrentUserId()) {
    throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
  }
}

export async function uploadStudioImageQuiet(
  file: File,
  owner?: string,
  options?: {
    signal?: AbortSignal;
    acquirePresignSlot?: () => Promise<void>;
    shrink?: boolean;
  },
): Promise<string> {
  const original = await normalizeImageFile(file);
  const normalizedFile =
    original && options?.shrink ? await shrinkImageForUpload(original) : original;
  if (!normalizedFile || !isMarketingToolImageContentType(normalizedFile.type)) {
    throw new Error("Unsupported image type");
  }
  assertMarketingOwner(owner);
  await options?.acquirePresignSlot?.();
  if (options?.signal?.aborted) throw createAbortError();
  const contentType = normalizedFile.type;
  const ownerHeaders = owner ? { "X-Expected-User-Id": owner } : undefined;
  const presign = await unwrap(
    quietApi.api["marketing-tools"].upload.$post(
      {
        json: {
          contentType,
          fileSize: normalizedFile.size,
          filename: normalizedFile.name,
        },
      },
      { headers: ownerHeaders, init: { signal: options?.signal } },
    ),
  );
  const upload = await fetch(presign.uploadUrl, {
    method: "PUT",
    body: normalizedFile,
    headers: { "Content-Type": contentType },
    signal: options?.signal,
  });
  if (!upload.ok) {
    throw new ApiError(
      `Upload failed with status ${upload.status}`,
      undefined,
      undefined,
      upload.status,
    );
  }
  assertMarketingOwner(owner);
  const confirmed = await unwrap(
    quietApi.api["marketing-tools"].upload.confirm.$post(
      {
        json: {
          contentType,
          fileSize: normalizedFile.size,
          filename: normalizedFile.name,
          key: presign.key,
        },
      },
      { headers: ownerHeaders, init: { signal: options?.signal } },
    ),
  );
  return confirmed.cdnUrl;
}

export async function uploadStudioReferenceMediaQuiet(
  file: File,
  options?: { owner?: string; signal?: AbortSignal; acquirePresignSlot?: () => Promise<void> },
): Promise<string> {
  if (!magi2ReferenceMediaByteLimit(file.type)) {
    throw new Error("Unsupported media type");
  }
  assertMarketingOwner(options?.owner);
  await options?.acquirePresignSlot?.();
  if (options?.signal?.aborted) throw createAbortError();
  const ownerHeaders = options?.owner ? { "X-Expected-User-Id": options.owner } : undefined;
  const presign = await unwrap(
    quietApi.api["marketing-tools"].upload.reference.$post(
      {
        json: {
          contentType: file.type as "video/mp4",
          fileSize: file.size,
          filename: file.name,
        },
      },
      { headers: ownerHeaders, init: { signal: options?.signal } },
    ),
  );
  const upload = await fetch(presign.uploadUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type },
    signal: options?.signal,
  });
  if (!upload.ok) {
    throw new ApiError(
      `Upload failed with status ${upload.status}`,
      undefined,
      undefined,
      upload.status,
    );
  }
  assertMarketingOwner(options?.owner);
  const confirmed = await unwrap(
    quietApi.api["marketing-tools"].upload.reference.confirm.$post(
      {
        json: {
          contentType: file.type as "video/mp4",
          fileSize: file.size,
          filename: file.name,
          key: presign.key,
        },
      },
      { headers: ownerHeaders, init: { signal: options?.signal } },
    ),
  );
  return confirmed.cdnUrl;
}

export function isMarketingUploadUrl(url: string, expectedUserId?: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (
    parsed.protocol !== "https:" ||
    !isMediaCdnHost(parsed.hostname) ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password
  ) {
    return false;
  }
  let decodedPath: string;
  try {
    decodedPath = parsed.pathname
      .split("/")
      .map((segment) => decodeURIComponent(segment))
      .join("/");
  } catch {
    return false;
  }
  if (decodedPath.split("/").some((segment) => segment === "..") || decodedPath.includes("\\")) {
    return false;
  }
  if (expectedUserId) {
    if (
      expectedUserId.includes("/") ||
      expectedUserId.includes("\\") ||
      expectedUserId === "." ||
      expectedUserId === ".."
    ) {
      return false;
    }
    const prefix = `/users/${expectedUserId}${MARKETING_UPLOAD_MARKER}`;
    return decodedPath.startsWith(prefix) && decodedPath.length > prefix.length;
  }
  const markerIndex = decodedPath.indexOf(MARKETING_UPLOAD_MARKER);
  return markerIndex >= 0 && decodedPath.length > markerIndex + MARKETING_UPLOAD_MARKER.length;
}

export function formatClipDurationBadge(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  return Number.isInteger(seconds) ? `${seconds}s` : `${Number(seconds.toFixed(1))}s`;
}

export function probeLocalMediaDurationSeconds(
  file: File,
  kind: "video" | "audio",
  timeoutMs = 12_000,
): Promise<number> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.reject(new Error("UNREADABLE_MEDIA_DURATION"));
  }
  const objectUrl = URL.createObjectURL(file);
  return new Promise<number>((resolve, reject) => {
    const element = document.createElement(kind);
    element.preload = "metadata";
    if (kind === "video") {
      (element as HTMLVideoElement).muted = true;
    }
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      element.onloadedmetadata = null;
      element.onerror = null;
      element.removeAttribute("src");
      URL.revokeObjectURL(objectUrl);
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("UNREADABLE_MEDIA_DURATION"));
    };
    const timer = window.setTimeout(fail, timeoutMs);
    element.onloadedmetadata = () => {
      if (settled) return;
      const duration = element.duration;
      if (!Number.isFinite(duration) || duration <= 0) {
        fail();
        return;
      }
      settled = true;
      cleanup();
      resolve(duration);
    };
    element.onerror = fail;
    element.src = objectUrl;
  });
}

export async function detectStudioImageMimeType(file: File): Promise<string | null> {
  const normalized = await normalizeImageFile(file);
  return normalized ? normalized.type : null;
}

export async function probeLocalImageMetadata(
  file: File,
  timeoutMs = 8_000,
): Promise<LocalImageMetadata> {
  if (typeof URL === "undefined" || typeof Image === "undefined") {
    throw new Error("UNREADABLE_IMAGE_METADATA");
  }
  const normalized = await normalizeImageFile(file);
  if (!normalized) {
    throw new Error("UNREADABLE_IMAGE_METADATA");
  }
  const objectUrl = URL.createObjectURL(normalized);
  return new Promise<LocalImageMetadata>((resolve, reject) => {
    const img = loadCdnImage(objectUrl);
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      URL.revokeObjectURL(objectUrl);
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("UNREADABLE_IMAGE_METADATA"));
    };
    const timer = window.setTimeout(fail, timeoutMs);
    img.onload = () => {
      if (settled) return;
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        fail();
        return;
      }
      settled = true;
      cleanup();
      resolve({
        width: img.naturalWidth,
        height: img.naturalHeight,
        mimeType: normalized.type,
        fileSize: normalized.size,
      });
    };
    img.onerror = fail;
  });
}

export function probeImageUrlDimensions(
  url: string,
  timeoutMs = 8_000,
): Promise<{ width: number; height: number }> {
  if (typeof Image === "undefined" || typeof window === "undefined") {
    return Promise.reject(new Error("UNREADABLE_IMAGE_METADATA"));
  }
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = loadCdnImage(url);
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("UNREADABLE_IMAGE_METADATA"));
    };
    const finish = () => {
      if (settled) return;
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        fail();
        return;
      }
      settled = true;
      cleanup();
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    const timer = window.setTimeout(fail, timeoutMs);
    img.onload = finish;
    img.onerror = fail;
    if (img.complete) {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) finish();
      else fail();
    }
  });
}

export async function ensureMarketingUploadUrl(url: string, userId?: string): Promise<string> {
  if (isMarketingUploadUrl(url, userId)) return url;
  const response = await fetch(url, { mode: "cors" });
  if (!response.ok) {
    throw new Error(`Unable to fetch media (${response.status})`);
  }
  const blob = await response.blob();
  const mime =
    blob.type === "image/png" || blob.type === "image/jpeg" || blob.type === "image/webp"
      ? blob.type
      : "image/png";
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/webp" ? "webp" : "png";
  const file = new File([blob], `studio-source.${ext}`, { type: mime });
  return uploadStudioImageQuiet(file, userId);
}
