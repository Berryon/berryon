import sharp from "sharp";
import {
  callModeration,
  isModerationConfigured,
  isSexualFlagged,
  logModerationUnavailable,
} from "./apimart-moderation";

// Output gate for the legacy worker path (apps/api/src/lib/fal-task-runner.ts).
//
// The generation runtime gates provider results by URL before materialization; production still runs
// most traffic on the legacy worker, where the provider result arrives as in-memory bytes and the
// provider URL is not retained. Sending those bytes directly is unusable: measured against the live
// endpoint on 2026-09-19, a 4.7MB image took 34s. Sending a downsized copy instead is fast and keeps
// the same property the runtime gate has, namely that nothing is ever written to storage:
//
//   4.7MB original -> 34.0s
//   1536px (1.7MB) -> 11.0s
//   1024px (742KB) -> 4.7s
//    768px (377KB) -> 2.7s   <- chosen
//
// 768px is still far more detail than the classifier's own internal resolution, and the sharp resize
// costs ~60ms. Images are moderated in parallel, so the delay is per submission, not per image.

const NORMALIZE_MAX_EDGE = 768;
const NORMALIZE_QUALITY = 88;

// Reported on the task so the user sees the localized content-policy message and the credits refund.
export const OUTPUT_BLOCKED_ERROR_CODE = "GENERATION_OUTPUT_BLOCKED";
export const OUTPUT_BLOCKED_ERROR_MESSAGE =
  "The generated result did not meet the content policy and was withheld. No credits were consumed.";

export type GeneratedImageLike = {
  imageData: Buffer | Uint8Array;
};

export type OutputModerationVerdict =
  | { kind: "clear" }
  | { kind: "blocked" }
  | { kind: "unavailable"; reason: string };

export function isOutputModerationEnabled(): boolean {
  if (!isModerationConfigured()) return false;
  // Same reasoning as the other layers: vitest loads apps/api/.env, so a real key must not turn every
  // API test into a live moderation call.
  return (
    process.env.NODE_ENV !== "test" || process.env.GENERATION_PROMPT_MODERATION_IN_TEST === "1"
  );
}

export function shouldOutputFailClosed(): boolean {
  return process.env.GENERATION_OUTPUT_MODERATION_FAIL_CLOSED === "1";
}

export async function normalizeForModeration(bytes: Buffer | Uint8Array): Promise<Buffer> {
  return await sharp(Buffer.from(bytes))
    .resize({
      width: NORMALIZE_MAX_EDGE,
      height: NORMALIZE_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: NORMALIZE_QUALITY })
    .toBuffer();
}

/** One call per image, issued in parallel: the endpoint accepts exactly one image per request. */
export async function moderateGeneratedImages(
  images: readonly GeneratedImageLike[],
): Promise<OutputModerationVerdict> {
  if (images.length === 0) return { kind: "clear" };
  const calls = await Promise.all(
    images.map(async (image) => {
      let normalized: Buffer;
      try {
        normalized = await normalizeForModeration(image.imageData);
      } catch {
        // An image we cannot decode cannot be proven clean.
        return { kind: "unavailable" as const, reason: "normalize_failed" };
      }
      return await callModeration([
        {
          type: "image_url",
          image_url: { url: `data:image/jpeg;base64,${normalized.toString("base64")}` },
        },
      ]);
    }),
  );

  const unavailable = calls.find((call) => call.kind === "unavailable");
  if (unavailable?.kind === "unavailable" && unavailable.reason !== "not_configured") {
    return { kind: "unavailable", reason: unavailable.reason };
  }
  const blocked = calls.some((call) => call.kind === "ok" && isSexualFlagged(call.payload));
  return blocked ? { kind: "blocked" } : { kind: "clear" };
}

/**
 * Decides what the caller should do with a freshly generated set of images. Returns null to continue,
 * or a failure to record instead of storing the result.
 *
 * A moderation outage follows the platform policy for the other layers: continue by default and alert,
 * or refuse when GENERATION_OUTPUT_MODERATION_FAIL_CLOSED=1.
 */
export async function resolveOutputModerationFailure(
  images: readonly GeneratedImageLike[],
): Promise<{ errorCode: string; errorMessage: string } | null> {
  if (!isOutputModerationEnabled()) return null;
  const verdict = await moderateGeneratedImages(images);
  if (verdict.kind === "clear") return null;
  if (verdict.kind === "unavailable") {
    logModerationUnavailable("image", verdict.reason);
    if (!shouldOutputFailClosed()) return null;
  }
  return { errorCode: OUTPUT_BLOCKED_ERROR_CODE, errorMessage: OUTPUT_BLOCKED_ERROR_MESSAGE };
}
