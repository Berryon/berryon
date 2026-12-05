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
// Two reviewers run in parallel on every request:
// - APIMart's moderation endpoint: a fixed taxonomy, strong on explicit sexual text and the
//   text-only `sexual/minors` category.
// - DeepSeek applying Berryon's own written policy (see GENERATION_CONTENT_POLICY). It is the only
//   reviewer that knows nudity is refused in any framing, and it sees the user's own words next to
//   the prompt the Agent wrote from them.
// Either reviewer can refuse. The dictionary only stands in for a reviewer that is unavailable.

export type PromptModerationVerdict = "sexual" | "sexual_minors" | "nudity";

export type PromptModerationOutcome =
  // policyReviewed=false: only the fixed-taxonomy endpoint answered, so the nudity rule is unchecked.
  | { kind: "clear"; policyReviewed?: boolean }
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

async function reviewWithProvider(text: string): Promise<PromptModerationOutcome> {
  const call = await callModeration(text);
  if (
    call.kind === "ok" &&
    typeof call.payload.results?.[0]?.categories?.["sexual/minors"] === "boolean"
  ) {
    const verdict = classifyModerationResponse(call.payload);
    return verdict ? { kind: "blocked", verdict } : { kind: "clear" };
  }
  return {
    kind: "unavailable",
    reason: call.kind === "unavailable" ? call.reason : "invalid_response",
  };
}

const VERDICT_PRIORITY: readonly PromptModerationVerdict[] = ["sexual_minors", "sexual", "nudity"];

/**
 * `text` is the generation context the provider endpoint classifies. `policyText` is what the policy
 * reviewer sees; Agent submissions add the user's own message to it. Defaults to `text`.
 */
export async function moderatePromptText(
  text: string,
  policyText: string = text,
): Promise<PromptModerationOutcome> {
  const [primary, policy] = await Promise.all([
    reviewWithProvider(text),
    isDeepSeekModerationConfigured()
      ? moderatePromptWithDeepSeek(policyText)
      : Promise.resolve({ kind: "unavailable" as const, reason: "not_configured" }),
  ]);
  if (policy.kind !== "unavailable") {
    // Observation only: the verdict and the model's self-reported scores, never the prompt text.
    appLogger.info(
      {
        event: "generation_prompt_policy_review",
        provider: "deepseek",
        outcome: policy.kind,
        verdict: policy.kind === "blocked" ? policy.verdict : "clear",
        primary: primary.kind === "blocked" ? primary.verdict : primary.kind,
        scores: policy.scores,
      },
      "generation prompt reviewed against policy",
    );
  }

  const verdicts = [primary, policy].flatMap((outcome) =>
    outcome.kind === "blocked" ? [outcome.verdict] : [],
  );
  const verdict = VERDICT_PRIORITY.find((candidate) => verdicts.includes(candidate));
  if (verdict) return { kind: "blocked", verdict };

  if (primary.kind === "unavailable" && primary.reason !== "not_configured") {
    logModerationUnavailable("prompt", primary.reason);
  }
  if (policy.kind !== "unavailable") return { kind: "clear", policyReviewed: true };
  if (policy.reason !== "not_configured") {
    logModerationUnavailable("prompt", `deepseek:${policy.reason}`);
  }
  if (primary.kind !== "unavailable") return { kind: "clear", policyReviewed: false };
  const reason =
    policy.reason === "not_configured"
      ? primary.reason
      : `apimart:${primary.reason};deepseek:${policy.reason}`;
  return { kind: "unavailable", reason };
}

export { logModerationUnavailable, resetModerationUnavailableLog };
