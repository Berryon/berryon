import type { VideoAspectRatio, VideoModel, VideoResolution } from "@repo/shared";
import { api, unwrap } from "@/lib/api";
import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";
import type { ReferenceUploadConfig } from "./marketing-video-reference-upload";

/** Server-side review budget is ~90s; the client gives the request a little more room. */
export const PRIVATE_AVATAR_CLIENT_TIMEOUT_MS = 120_000;

/** Kebab-case page slug; mirrors the shared private-avatar schema's `toolSlug` rule. */
const TOOL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type PrivateAvatarMode = "photos" | "presets";

export type PrivateAvatarConfig = ReferenceUploadConfig & {
  /** Label for the primary "use your own photos" mode. */
  photosModeLabel: string;
  /** Label for the secondary "no photos" AI-performer mode. */
  presetsModeLabel: string;
  /** Permission + not-a-public-figure confirmation shown beside the required checkbox. */
  consentLabel: string;
  /** Small print under the upload slots about the provider review and retention. */
  photosNote: string;
  /** Submit button label while the review request is in flight. */
  reviewingLabel: string;
  /** Status line while the review request is in flight; must not promise an instant result. */
  reviewingNote: string;
  /** Keep prompt-preset chips visible while the photo mode is active (style presets). */
  showPresetsInPhotosMode?: boolean;
  /** 422: the provider's private-likeness review refused the photos. Nothing was charged. */
  refusedMessage: string;
  /** 503 / client timeout: the review outlived its budget; retry with the same photos. */
  timeoutMessage: string;
  /** 502 or other provider failure during review; retryable. */
  providerErrorMessage: string;
};

export type PrivateAvatarErrorCopy = Pick<
  PrivateAvatarConfig,
  "refusedMessage" | "timeoutMessage" | "providerErrorMessage"
>;

export type PrivateAvatarRequestBody = {
  prompt: string;
  /** The private-avatar endpoint only accepts Seedance 2.0. */
  model: "seedance-2.0";
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  generateAudio?: boolean;
  referenceImages: string[];
  consent: true;
  /** Kebab-case slug of the trend page that owns the request; the task is attributed to it. */
  toolSlug: string;
};

export type PrivateAvatarReviewFailure = {
  kind: "refused" | "timeout" | "provider";
  message: string;
  retryable: boolean;
};

/** The endpoint accepts 1-2 uploaded photos, a literal `consent: true`, and the page slug. */
export function buildPrivateAvatarRequestBody(input: {
  prompt: string;
  model: VideoModel;
  duration: number;
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  generateAudio?: boolean;
  referenceImages: readonly (string | null | undefined)[];
  consent: boolean;
  toolSlug: string;
}): PrivateAvatarRequestBody | null {
  if (input.consent !== true || input.model !== "seedance-2.0") return null;
  const referenceImages = input.referenceImages.filter((url): url is string => Boolean(url));
  if (referenceImages.length < 1 || referenceImages.length > 2) return null;
  const toolSlug = input.toolSlug.trim();
  if (!toolSlug || toolSlug.length > 100 || !TOOL_SLUG_PATTERN.test(toolSlug)) return null;
  return {
    prompt: input.prompt.trim(),
    model: input.model,
    duration: input.duration,
    aspectRatio: input.aspectRatio,
    ...(input.resolution ? { resolution: input.resolution } : {}),
    ...(input.generateAudio === undefined ? {} : { generateAudio: input.generateAudio }),
    referenceImages,
    consent: true,
    toolSlug,
  };
}

/** Submit is allowed only with consent and every required (at least one) upload present. */
export function isPrivateAvatarReady(input: {
  config: PrivateAvatarConfig | undefined;
  consent: boolean;
  referenceImages: readonly (string | null)[];
  slotCount: number;
}): boolean {
  if (!input.config || input.consent !== true || input.slotCount < 1) return false;
  const uploaded = input.referenceImages
    .slice(0, input.slotCount)
    .filter((url): url is string => Boolean(url)).length;
  const required = input.config.required ? input.slotCount : 1;
  return uploaded >= required;
}

/**
 * Map the endpoint's status codes to a review state. 422 means the photos were refused and
 * will be refused again, so the UI must not retry them automatically. 503 (review budget
 * expired) and 502/provider failures stay retryable with the same photos.
 */
export function resolvePrivateAvatarReviewFailure(input: {
  code?: string;
  status?: number;
  copy: PrivateAvatarErrorCopy;
}): PrivateAvatarReviewFailure | null {
  if (input.status === 422) {
    return { kind: "refused", message: input.copy.refusedMessage, retryable: false };
  }
  // The provider being unconfigured also returns 503, but it is not a pending review.
  if (input.status === 503 && !/UNAVAILABLE/i.test(input.code ?? "")) {
    return { kind: "timeout", message: input.copy.timeoutMessage, retryable: true };
  }
  if (input.status === 502 || input.status === 503) {
    return { kind: "provider", message: input.copy.providerErrorMessage, retryable: true };
  }
  return null;
}

/** fetch aborts (AbortSignal.timeout) are not ApiError instances; treat them as a review timeout. */
export function isPrivateAvatarClientTimeout(error: unknown): boolean {
  return (
    error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

type PrivateAvatarSubmission = { task: MarketingToolTaskSummary };

/**
 * Runs the provider private-likeness review and mints the generation task in one request.
 * The review is synchronous server-side, so the request can stay open for up to ~90s.
 */
export async function submitPrivateAvatarVideo(
  body: PrivateAvatarRequestBody,
  headers: Record<string, string>,
): Promise<PrivateAvatarSubmission> {
  return unwrap(
    api.api["marketing-tools"].video["private-avatar"].$post(
      { json: body },
      {
        headers,
        init: { signal: AbortSignal.timeout(PRIVATE_AVATAR_CLIENT_TIMEOUT_MS) },
      },
    ),
  );
}
