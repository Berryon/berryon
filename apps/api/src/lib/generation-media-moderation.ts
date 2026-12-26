import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { mediaUploads } from "../db/schema";
import {
  callModeration,
  isImageSexualFlagged,
  isModerationConfigured,
  logModerationUnavailable,
  type ModerationPayload,
} from "./apimart-moderation";
import {
  type TaskMediaInputSource,
  taskImageResourceReferences,
} from "./generation-task-media-inputs";
import { GenerationTaskSubmissionError } from "./generation-task-service-helpers";
import { appLogger } from "./logger";
import { mediaResourceKey } from "./media-resource-access";
import { mediaCdnUrl } from "./media-url";
import { deleteFromR2, isR2Configured } from "./r2";

// Reference-image gate, run at submission time before a task is created or its price is reserved.
//
// Why here rather than in the generation runtime: the uploaded material lives in our storage and this
// is where the deletion facility exists, so a hit can remove the material instead of leaving it
// behind. Measured cost on 2026-09-19: one call per image (the endpoint accepts exactly one image per
// request), issued in parallel, so wall time is a flat 2.5-3.4s regardless of how many images the
// request carries. Submissions without image inputs pay nothing.
//
// Why it does not ban: image inputs never carry `sexual/minors`, so a hit is a generic sexual signal.
// It refuses the submission, deletes the material the user just uploaded and records the audit event
// for human review; the account itself is not banned on an image verdict.

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "avif",
  "heic",
  "heif",
]);

export const MEDIA_BLOCKED_REASON = "GENERATION_CONTENT_BLOCKED:moderation_image_sexual";
const MEDIA_MODERATION_CACHE_VERSION = "apimart-moderation-v1";
const MEDIA_MODERATION_CACHE_TTL_MS = 15 * 60 * 1000;
const MEDIA_MODERATION_CACHE_MAX_ENTRIES = 10_000;

const clearVerdictCache = new Map<string, number>();

export function isImmutableModeratableKey(key: string): boolean {
  if (!key || key.includes("..")) return false;
  if (
    key.startsWith("staging/") ||
    key.includes("/staging/") ||
    key.endsWith(".staging") ||
    key.startsWith("generation-prepared/")
  ) {
    return false;
  }
  return key.startsWith("generation-results/");
}

export function isExtensionlessResultKey(key: string): boolean {
  return isImmutableModeratableKey(key) && !(key.split("/").pop()?.includes(".") ?? true);
}

function isMediaModerationCacheEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "test" || process.env.GENERATION_MEDIA_MODERATION_CACHE_IN_TEST === "1"
  );
}

export function clearMediaModerationCache(): void {
  clearVerdictCache.clear();
}

function cacheEntryKey(key: string): string {
  return `${MEDIA_MODERATION_CACHE_VERSION}\0${MEDIA_BLOCKED_REASON}\0${key}`;
}

function isKeyCachedClear(key: string, now: number): boolean {
  if (!isMediaModerationCacheEnabled() || !isImmutableModeratableKey(key)) return false;
  const cacheKey = cacheEntryKey(key);
  const expiresAt = clearVerdictCache.get(cacheKey);
  if (expiresAt === undefined) return false;
  if (expiresAt <= now) {
    clearVerdictCache.delete(cacheKey);
    return false;
  }
  return true;
}

function rememberKeyClear(key: string, now: number): void {
  if (!isMediaModerationCacheEnabled() || !isImmutableModeratableKey(key)) return;
  if (clearVerdictCache.size >= MEDIA_MODERATION_CACHE_MAX_ENTRIES) {
    const oldest = clearVerdictCache.keys().next().value;
    if (oldest !== undefined) clearVerdictCache.delete(oldest);
  }
  clearVerdictCache.set(cacheEntryKey(key), now + MEDIA_MODERATION_CACHE_TTL_MS);
}

export function mediaUrlForKey(key: string): string {
  return mediaCdnUrl(key);
}

export function keyFromMediaUrl(url: string): string | null {
  try {
    return mediaResourceKey(url);
  } catch {
    return null;
  }
}

export function isImageKey(key: string): boolean {
  const extension = key.split(".").pop()?.toLowerCase();
  return extension !== undefined && IMAGE_EXTENSIONS.has(extension);
}

/**
 * Callers select still-image slots first because Workflow video and audio keys can also lack extensions.
 */
export function imageKeysFromMediaInputs(inputs: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const input of inputs) {
    const key = keyFromMediaUrl(input);
    if (key && (isImageKey(key) || isExtensionlessResultKey(key))) keys.add(key);
  }
  return [...keys];
}

export type MediaModerationVerdict =
  | { kind: "clear" }
  | { kind: "blocked"; keys: readonly string[] }
  | { kind: "unavailable"; reason: string };

export function classifyImageModeration(
  results: readonly ModerationPayload[],
  keys: readonly string[],
): MediaModerationVerdict {
  const blocked = keys.filter((_, index) => isImageSexualFlagged(results[index] ?? {}));
  return blocked.length > 0 ? { kind: "blocked", keys: blocked } : { kind: "clear" };
}

/**
 * Moderates every key in one parallel wave. A single unavailable call makes the whole verdict
 * unavailable, because a partial answer cannot prove the request is clean.
 */
export async function moderateImageKeys(keys: readonly string[]): Promise<MediaModerationVerdict> {
  if (keys.length === 0) return { kind: "clear" };
  const now = Date.now();
  const uncachedKeys = keys.filter((key) => !isKeyCachedClear(key, now));
  if (uncachedKeys.length === 0) return { kind: "clear" };
  const calls = await Promise.all(
    uncachedKeys.map((key) =>
      callModeration([{ type: "image_url", image_url: { url: mediaUrlForKey(key) } }]),
    ),
  );
  const unavailable = calls.find((call) => call.kind === "unavailable");
  if (unavailable?.kind === "unavailable" && unavailable.reason !== "not_configured") {
    return { kind: "unavailable", reason: unavailable.reason };
  }
  const verdict = classifyImageModeration(
    calls.map((call) => (call.kind === "ok" ? call.payload : {})),
    uncachedKeys,
  );
  if (verdict.kind === "clear") {
    const rememberedAt = Date.now();
    for (let index = 0; index < uncachedKeys.length; index += 1) {
      if (calls[index]?.kind === "ok") {
        rememberKeyClear(uncachedKeys[index]!, rememberedAt);
      }
    }
  }
  return verdict;
}

export function isMediaModerationEnabled(): boolean {
  if (!isModerationConfigured()) return false;
  // Same reasoning as the prompt layer: vitest loads apps/api/.env, so a real key must not turn every
  // API test into a live moderation call.
  return (
    process.env.NODE_ENV !== "test" || process.env.GENERATION_PROMPT_MODERATION_IN_TEST === "1"
  );
}

/**
 * Deletes uploaded material that was just refused.
 *
 * Scope is deliberately narrow: only this user's own upload receipts. Library assets and generated
 * images can be referenced from other work, and a generic sexual score is not strong enough evidence
 * to destroy them automatically, so those are left for admin review via the recorded audit event.
 */
export async function deleteBlockedUploads(
  userId: string,
  keys: readonly string[],
): Promise<readonly string[]> {
  if (keys.length === 0 || !isR2Configured()) return [];
  const rows = await db
    .select({ id: mediaUploads.id, r2Key: mediaUploads.r2Key, stagingKey: mediaUploads.stagingKey })
    .from(mediaUploads)
    .where(and(eq(mediaUploads.userId, userId), inArray(mediaUploads.r2Key, [...keys])));
  const deleted: string[] = [];
  for (const row of rows) {
    try {
      await deleteFromR2(row.r2Key);
      await db.delete(mediaUploads).where(eq(mediaUploads.id, row.id));
      deleted.push(row.r2Key);
    } catch {
      // Deletion is best effort: the submission is already refused and the audit event records the
      // key, so an admin can purge it. Never let cleanup failure change the response.
    }
  }
  return deleted;
}

export { logModerationUnavailable };

/**
 * Refuse blocked submissions before task creation, reservation or dispatch and remove the
 * triggering upload. Outages alert and allow by default. GENERATION_MEDIA_MODERATION_FAIL_CLOSED=1 blocks them.
 */
export async function assertSubmissionMediaModerated(input: {
  userId: string;
  taskType: string;
  requestPayload: unknown;
}): Promise<void> {
  if (!isMediaModerationEnabled()) return;
  const references = taskImageResourceReferences({
    type: input.taskType,
    requestPayload: input.requestPayload,
    providerModel: "",
  } as TaskMediaInputSource);
  const keys = imageKeysFromMediaInputs(references);
  if (keys.length === 0) return;

  const verdict = await moderateImageKeys(keys);
  if (verdict.kind === "clear") return;
  if (verdict.kind === "unavailable") {
    logModerationUnavailable("image", verdict.reason);
    if (process.env.GENERATION_MEDIA_MODERATION_FAIL_CLOSED !== "1") return;
    throw new GenerationTaskSubmissionError(
      "Not allowed",
      403,
      "GENERATION_CONTENT_BLOCKED",
      undefined,
      MEDIA_BLOCKED_REASON,
    );
  }

  const deleted = await deleteBlockedUploads(input.userId, verdict.keys);
  // A block is a normal refusal, not an outage: log it at info without the material itself.
  appLogger.info(
    {
      event: "generation_media_blocked",
      userId: input.userId,
      taskType: input.taskType,
      verdict: "sexual",
      deletedUploads: deleted.length,
    },
    "reference image refused",
  );
  throw new GenerationTaskSubmissionError(
    "Not allowed",
    403,
    "GENERATION_CONTENT_BLOCKED",
    undefined,
    MEDIA_BLOCKED_REASON,
  );
}

/**
 * Retry-time gate over a whole batch. One parallel wave covers every task's images, so a batch retry
 * does not pay the moderation latency once per task.
 */
export async function assertRetryMediaModerated(input: {
  userId: string;
  tasks: readonly TaskMediaInputSource[];
}): Promise<void> {
  if (!isMediaModerationEnabled()) return;
  const keys = [
    ...new Set(
      input.tasks.flatMap((task) => imageKeysFromMediaInputs(taskImageResourceReferences(task))),
    ),
  ];
  if (keys.length === 0) return;

  const verdict = await moderateImageKeys(keys);
  if (verdict.kind === "clear") return;
  if (verdict.kind === "unavailable") {
    logModerationUnavailable("image", verdict.reason);
    if (process.env.GENERATION_MEDIA_MODERATION_FAIL_CLOSED !== "1") return;
  } else {
    await deleteBlockedUploads(input.userId, verdict.keys);
  }
  throw new GenerationTaskSubmissionError(
    "Not allowed",
    403,
    "GENERATION_CONTENT_BLOCKED",
    undefined,
    MEDIA_BLOCKED_REASON,
  );
}
