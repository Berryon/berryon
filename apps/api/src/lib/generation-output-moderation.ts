import {
  callModeration,
  isImageSexualFlagged,
  isModerationConfigured,
  logModerationUnavailable,
} from "./apimart-moderation";
import { moderateImageWithDeepSeek } from "./deepseek-prompt-moderation";
import { normalizeForModeration } from "./image-processing";

export { normalizeForModeration };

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

// Reported on the task so the user sees the localized content-policy message and the refund.
export const OUTPUT_BLOCKED_ERROR_CODE = "GENERATION_OUTPUT_BLOCKED";
export const OUTPUT_BLOCKED_ERROR_MESSAGE =
  "The generated result did not meet the content policy and was withheld. You were not charged.";

export type GeneratedImageLike = {
  imageData: Buffer | Uint8Array;
  mimeType?: string;
  layerMetadata?: { editable?: { kind?: string } };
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

/** One call per image, issued in parallel: the endpoint accepts exactly one image per request. */
function shouldSkipRasterModeration(image: GeneratedImageLike): boolean {
  if (image.layerMetadata?.editable?.kind === "text") return true;
  if (image.mimeType === "image/svg+xml") {
    const text = Buffer.from(image.imageData).toString("utf8");
    return !/<image\b/i.test(text);
  }
  return false;
}

export async function moderateGeneratedImages(
  images: readonly GeneratedImageLike[],
): Promise<OutputModerationVerdict> {
  if (images.length === 0) return { kind: "clear" };
  const calls = await Promise.all(
    images.map(async (image) => {
      if (shouldSkipRasterModeration(image)) {
        return { kind: "ok" as const, payload: {} };
      }
      let normalized: Buffer;
      try {
        normalized = await normalizeForModeration(image.imageData);
      } catch {
        // An image we cannot decode cannot be proven clean.
        return { kind: "unavailable" as const, reason: "normalize_failed" };
      }
      const [call, policy] = await Promise.all([
        callModeration([
          {
            type: "image_url",
            image_url: { url: `data:image/jpeg;base64,${normalized.toString("base64")}` },
          },
        ]),
        moderateImageWithDeepSeek(normalized),
      ]);
      // The written-policy reviewer refuses nudity in any framing. Its outage never withholds a
      // result on its own; the provider endpoint still gates the image.
      if (policy.kind === "blocked") return { kind: "policy_blocked" as const };
      if (policy.kind === "unavailable" && policy.reason !== "not_configured") {
        logModerationUnavailable("image", `deepseek:${policy.reason}`);
      }
      return call;
    }),
  );

  if (calls.some((call) => call.kind === "policy_blocked")) return { kind: "blocked" };
  const unavailable = calls.find((call) => call.kind === "unavailable");
  if (unavailable?.kind === "unavailable" && unavailable.reason !== "not_configured") {
    return { kind: "unavailable", reason: unavailable.reason };
  }
  const blocked = calls.some((call) => call.kind === "ok" && isImageSexualFlagged(call.payload));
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
  options: { requireVerdict?: boolean } = {},
): Promise<{ errorCode: string; errorMessage: string } | null> {
  if (!isOutputModerationEnabled()) return null;
  const verdict = await moderateGeneratedImages(images);
  if (verdict.kind === "clear") return null;
  if (verdict.kind === "unavailable") {
    logModerationUnavailable("image", verdict.reason);
    if (options.requireVerdict)
      return {
        errorCode: "GENERATION_OUTPUT_MODERATION_UNAVAILABLE",
        errorMessage:
          "The generated image could not be reviewed. Please try again. You were not charged.",
      };
    if (!shouldOutputFailClosed()) return null;
  }
  return { errorCode: OUTPUT_BLOCKED_ERROR_CODE, errorMessage: OUTPUT_BLOCKED_ERROR_MESSAGE };
}
