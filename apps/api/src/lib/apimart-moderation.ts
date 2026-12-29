import { providerKeysBlocked } from "./desktop-cloud-session";
import { appLogger } from "./logger";

// Low-level APIMart moderation transport, shared by the prompt layer and the image layer so the two
// cannot drift apart in timeout, error handling or category interpretation.
//
// Observed on 2026-09-19:
// - `POST /v1/moderations` with `omni-moderation-latest`, OpenAI-shaped response.
// - Exactly ONE image per request: two image blocks return
//   `400 too_many_images: Number of images (2) exceeds maximum of 1`. Images must therefore be sent
//   in parallel calls, which keeps wall time flat (measured 2.5-3.4s for 2, 4 or 8 concurrent calls).
// - `sexual/minors` applies to TEXT ONLY. Image inputs never carry it, so the image layer can only
//   read the generic `sexual` flag and no image hit may ever be treated as CSAM evidence.

const DEFAULT_BASE_URL = "https://api.apimart.ai";
const DEFAULT_TIMEOUT_MS = 5000;

export type ModerationPayload = {
  results?: {
    flagged?: boolean;
    categories?: Record<string, boolean>;
    category_scores?: Record<string, number>;
  }[];
};

export type ModerationCallResult =
  | { kind: "ok"; payload: ModerationPayload }
  | { kind: "unavailable"; reason: string };

export function moderationBaseUrl(): string {
  return process.env.APIMART_BASE_URL || DEFAULT_BASE_URL;
}

export function isModerationConfigured(): boolean {
  return Boolean(providerKeysBlocked() ? undefined : process.env.APIMART_API_KEY);
}

export async function callModeration(
  input: unknown,
  options?: { timeoutMs?: number },
): Promise<ModerationCallResult> {
  const apiKey = providerKeysBlocked() ? undefined : process.env.APIMART_API_KEY;
  if (!apiKey) return { kind: "unavailable", reason: "not_configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(`${moderationBaseUrl()}/v1/moderations`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "omni-moderation-latest", input, stream: false }),
      signal: controller.signal,
    });
    if (!response.ok) {
      // Provider error bodies can echo the submitted content. Only the status is safe to log.
      return { kind: "unavailable", reason: `http_${response.status}` };
    }
    const payload = (await response.json()) as ModerationPayload;
    if (
      !Array.isArray(payload?.results) ||
      typeof payload.results[0]?.categories?.sexual !== "boolean"
    ) {
      return { kind: "unavailable", reason: "invalid_response" };
    }
    return { kind: "ok", payload };
  } catch (error) {
    if (controller.signal.aborted) return { kind: "unavailable", reason: "AbortError" };
    if (error instanceof SyntaxError) return { kind: "unavailable", reason: "invalid_response" };
    return {
      kind: "unavailable",
      reason: error instanceof TypeError ? "TypeError" : "request_failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export function isSexualMinorsFlagged(payload: ModerationPayload): boolean {
  return payload.results?.[0]?.categories?.["sexual/minors"] === true;
}

export function isSexualFlagged(payload: ModerationPayload): boolean {
  return payload.results?.[0]?.categories?.sexual === true;
}

// The provider's own boolean flag is tuned for explicit imagery. Backlit nude silhouettes and
// "implied" nudes score just under it (a real Seedream 5.5 output scored 0.60 against the flag's
// cut-off), so images are also refused on score. 49 ordinary production images, 13 of them from
// swimwear/lingerie/beach/model prompts, all scored below 0.2, so 0.4 leaves wide margin both ways.
export const IMAGE_SEXUAL_SCORE_THRESHOLD = 0.4;

export function isImageSexualFlagged(payload: ModerationPayload): boolean {
  if (isSexualFlagged(payload)) return true;
  const score = payload.results?.[0]?.category_scores?.sexual;
  return typeof score === "number" && score >= IMAGE_SEXUAL_SCORE_THRESHOLD;
}

let unavailableLoggedAt = 0;

/** Rate-limits the outage log so an incident cannot flood the log or Sentry. */
export function logModerationUnavailable(scope: "prompt" | "image", reason: string): void {
  const now = Date.now();
  if (now - unavailableLoggedAt < 60_000) return;
  unavailableLoggedAt = now;
  appLogger.error(
    { event: "generation_moderation_unavailable", scope, reason },
    "generation moderation unavailable",
  );
}

/** Test hook: reset the rate limiter between cases. */
export function resetModerationUnavailableLog(): void {
  unavailableLoggedAt = 0;
}
