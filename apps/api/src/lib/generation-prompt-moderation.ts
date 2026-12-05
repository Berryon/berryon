import {
  callModeration,
  isModerationConfigured,
  isSexualFlagged,
  isSexualMinorsFlagged,
  logModerationUnavailable,
  type ModerationPayload,
  resetModerationUnavailableLog,
} from "./apimart-moderation";
import {
  isDeepSeekModerationConfigured,
  moderatePromptWithDeepSeek,
} from "./deepseek-prompt-moderation";
import { appLogger } from "./logger";

// Semantic review of requested content, including ambiguous dictionary candidates.
//
// The dictionary cannot see euphemisms, phrasing it has never listed, or a language nobody added yet,
// so requested text uses APIMart first and DeepSeek only when the primary reviewer is unavailable.

export type PromptModerationVerdict = "sexual" | "sexual_minors";

export type PromptModerationOutcome =
  | { kind: "clear" }
  | { kind: "blocked"; verdict: PromptModerationVerdict }
  | { kind: "unavailable"; reason: string };

export function isPromptModerationConfigured(): boolean {
  return isModerationConfigured() || isDeepSeekModerationConfigured();
}

/**
 * Vitest loads apps/api/.env, so a real key in that file would make every API test call the live
 * moderation endpoint: slow, flaky and billable. The integration point skips in tests unless
 * GENERATION_PROMPT_MODERATION_IN_TEST=1 opts a specific test in. Direct calls to moderatePromptText
 * are unaffected, which is how the transport tests stay runnable.
 */
export function isPromptModerationEnabled(): boolean {
  if (!isPromptModerationConfigured()) return false;
  return (
    process.env.NODE_ENV !== "test" || process.env.GENERATION_PROMPT_MODERATION_IN_TEST === "1"
  );
}

/**
 * Whether unavailable semantic reviewers block a lexically clean prompt. Defaults to "open";
 * GENERATION_PROMPT_MODERATION_FAIL_CLOSED=1 refuses when neither reviewer is available.
 */
export function shouldFailClosed(): boolean {
  return process.env.GENERATION_PROMPT_MODERATION_FAIL_CLOSED === "1";
}

export function classifyModerationResponse(
  payload: ModerationPayload,
): PromptModerationVerdict | null {
  // Child safety first: `sexual/minors` is the category this layer exists for, and it applies to text.
  if (isSexualMinorsFlagged(payload)) return "sexual_minors";
  // Use the provider's category flag, including contextual and euphemistic phrasing, rather than
  // a score threshold of our own. The dictionary is only an availability fallback.
  if (isSexualFlagged(payload)) return "sexual";
  return null;
}

export async function moderatePromptText(text: string): Promise<PromptModerationOutcome> {
  const call = await callModeration(text);
  if (
    call.kind === "ok" &&
    typeof call.payload.results?.[0]?.categories?.["sexual/minors"] === "boolean"
  ) {
    const verdict = classifyModerationResponse(call.payload);
    return verdict ? { kind: "blocked", verdict } : { kind: "clear" };
  }

  const reason = call.kind === "unavailable" ? call.reason : "invalid_response";
  if (!isDeepSeekModerationConfigured()) return { kind: "unavailable", reason };
  if (reason !== "not_configured") logModerationUnavailable("prompt", reason);
  const fallback = await moderatePromptWithDeepSeek(text);
  appLogger.info(
    {
      event: "generation_prompt_moderation_fallback",
      provider: "deepseek",
      outcome: fallback.kind,
      ...(fallback.kind === "unavailable"
        ? { reason: fallback.reason }
        : {
            verdict: fallback.kind === "blocked" ? fallback.verdict : "clear",
            scores: fallback.scores,
          }),
    },
    "generation prompt reviewed by fallback",
  );
  if (fallback.kind === "unavailable") {
    return { kind: "unavailable", reason: `apimart:${reason};deepseek:${fallback.reason}` };
  }
  return fallback;
}

export { logModerationUnavailable, resetModerationUnavailableLog };
