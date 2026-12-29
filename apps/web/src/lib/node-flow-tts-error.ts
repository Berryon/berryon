import { ERROR_CODES } from "@repo/shared";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { getApiKeyNeed, showApiKeyToast } from "./api-keys";
import { getCurrentUserId } from "./auth-client";
import { promptFirstPurchase } from "./first-purchase";

/** How a failed voiceover request should be presented to the user. */
export type NodeFlowTtsFailure =
  | { kind: "insufficientBalance" }
  | { kind: "rateLimited"; retryAfterSeconds: number | null }
  | { kind: "other" };

interface ApiErrorLike {
  status?: unknown;
  code?: unknown;
  details?: unknown;
}

function readRetryAfterSeconds(details: unknown): number | null {
  if (typeof details !== "object" || details === null) return null;
  const value = (details as Record<string, unknown>).retryAfterSeconds;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return Math.ceil(value);
}

export const TERMINAL_TTS_ATTEMPT_CODES = new Set([
  "TTS_ATTEMPTS_EXHAUSTED",
  "TTS_ASSET_MISSING",
  "AUDIO_TASK_FAILED",
  "AUDIO_SUBMIT_UNKNOWN",
  ERROR_CODES.GENERATION_CONTENT_BLOCKED,
  "TTS_REQUEST_KEY_MISMATCH",
]);

export const SPENT_TTS_KEY_CODES = new Set([
  "TTS_ATTEMPTS_EXHAUSTED",
  "TTS_ASSET_MISSING",
  "TTS_REQUEST_KEY_MISMATCH",
]);

/** True when retrying with the same idempotency requestKey will never succeed and the key must be rotated. */
export function shouldResetNodeFlowTtsAttempt(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code } = error as ApiErrorLike;
  return typeof code === "string" && TERMINAL_TTS_ATTEMPT_CODES.has(code);
}

/**
 * Classifies a voiceover failure from the shared API error contract: 402 + INSUFFICIENT_BALANCE
 * means the balance cannot cover the charge, 429 carries `details.retryAfterSeconds`. Duck-typed so
 * it works for any `ApiError` copy and never throws on a non-error value.
 */
export function classifyNodeFlowTtsError(error: unknown): NodeFlowTtsFailure {
  if (typeof error !== "object" || error === null) return { kind: "other" };
  const { status, code, details } = error as ApiErrorLike;
  if (status === 402 && code === ERROR_CODES.INSUFFICIENT_BALANCE) {
    return { kind: "insufficientBalance" };
  }
  if (status === 429) {
    if (typeof code === "string" && TERMINAL_TTS_ATTEMPT_CODES.has(code)) {
      return { kind: "other" };
    }
    return { kind: "rateLimited", retryAfterSeconds: readRetryAfterSeconds(details) };
  }
  return { kind: "other" };
}

type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * Localized message for a failed voiceover. `generic` is the surface's own "could not generate"
 * copy; `namespace` selects the `audio` (timeline) or `audioNode` locale block.
 */
export function describeNodeFlowTtsFailure(
  error: unknown,
  t: Translate,
  namespace: "audio" | "audioNode",
  generic: string,
): string {
  const failure = classifyNodeFlowTtsError(error);
  if (error instanceof Error && getApiKeyNeed((error as ApiErrorLike).code as string))
    return error.message;
  if (
    namespace === "audioNode" &&
    typeof error === "object" &&
    error !== null &&
    (error as ApiErrorLike).code === "AUDIO_SUBMIT_UNKNOWN"
  )
    return t("audioNode.submitUnknown");
  if (
    typeof error === "object" &&
    error !== null &&
    (error as ApiErrorLike).code === "QUOTE_CHANGED"
  ) {
    return t("refreshPrice");
  }
  if (failure.kind === "insufficientBalance") return t(`${namespace}.insufficientBalance`);
  if (failure.kind === "rateLimited") {
    return failure.retryAfterSeconds === null
      ? t(`${namespace}.rateLimited`)
      : t(`${namespace}.retryAfter`, { seconds: failure.retryAfterSeconds });
  }
  return generic;
}

export function promptNodeFlowTtsKey(error: unknown): boolean {
  const { code, details } = (error ?? {}) as ApiErrorLike;
  const need = getApiKeyNeed(typeof code === "string" ? code : null);
  if (need) showApiKeyToast(need, details as Record<string, unknown> | undefined);
  return need !== null;
}

/**
 * Opens the purchase flow after a balance failure: the first-purchase prompt when the user never
 * bought credit, otherwise the regular top-up dialog. Never throws.
 */
export async function openNodeFlowTtsPurchase(): Promise<void> {
  try {
    const userId = getCurrentUserId();
    if (userId && (await promptFirstPurchase(userId))) return;
  } catch {
    // Fall through to the plain top-up dialog.
  }
  openRechargeDialog("insufficient_balance");
}
