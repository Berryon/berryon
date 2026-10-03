import {
  callModeration,
  isModerationConfigured,
  isSexualFlagged,
  isSexualMinorsFlagged,
  logModerationUnavailable,
  type ModerationPayload,
  resetModerationUnavailableLog,
} from "./apimart-moderation";

// Semantic review of requested content, including ambiguous dictionary candidates.
//
// The dictionary cannot see euphemisms, phrasing it has never listed, or a language nobody added yet,
// so every requested prompt is classified by a moderation model. Transport, category flags and
// the verified live facts about the endpoint live in apimart-moderation.ts.

export type PromptModerationVerdict = "sexual" | "sexual_minors";

export type PromptModerationOutcome =
  | { kind: "clear" }
  | { kind: "blocked"; verdict: PromptModerationVerdict }
  | { kind: "unavailable"; reason: string };

export function isPromptModerationConfigured(): boolean {
  return isModerationConfigured();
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
 * Whether a failed moderation call blocks or allows the prompt. Defaults to "open" so a provider
 * outage cannot stop every generation on the platform; set GENERATION_PROMPT_MODERATION_FAIL_CLOSED
 * to "1" to refuse prompts whenever the classifier cannot be reached instead.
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
  if (call.kind === "unavailable") return call;
  if (typeof call.payload.results?.[0]?.categories?.["sexual/minors"] !== "boolean") {
    return { kind: "unavailable", reason: "invalid_response" };
  }
  const verdict = classifyModerationResponse(call.payload);
  return verdict ? { kind: "blocked", verdict } : { kind: "clear" };
}

export { logModerationUnavailable, resetModerationUnavailableLog };
