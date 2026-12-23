import { appLogger } from "./logger";
import { recordSecurityEvent } from "./security-audit";
import { getSecurityPolicyOverrides } from "./security-policy-registry";

// Content blocks reject the request. Account bans remain a manual administrator action.

const CHILD_SAFETY_REASON_PREFIX = "GENERATION_CONTENT_BLOCKED:child_safety_";

// The moderation layer reports its own categories through the same audit reason channel.
const MODERATION_MINORS_REASON = "GENERATION_CONTENT_BLOCKED:moderation_sexual_minors";
const MODERATION_SEXUAL_REASON = "GENERATION_CONTENT_BLOCKED:moderation_sexual";
const NUDITY_REASONS = new Set([
  "GENERATION_CONTENT_BLOCKED:nudity",
  "GENERATION_CONTENT_BLOCKED:moderation_nudity",
]);

export type EscalatedBlockVerdict =
  | "csam_term"
  | "minor_sexualized"
  | "moderation_sexual_minors"
  | "moderation_sexual"
  | "nudity";

export function parseChildSafetyBlockReason(
  reason: string | undefined,
): EscalatedBlockVerdict | null {
  if (!reason) return null;
  if (reason === MODERATION_MINORS_REASON) return "moderation_sexual_minors";
  if (reason === MODERATION_SEXUAL_REASON) return "moderation_sexual";
  if (NUDITY_REASONS.has(reason)) return "nudity";
  if (!reason.startsWith(CHILD_SAFETY_REASON_PREFIX)) return null;
  const verdict = reason.slice(CHILD_SAFETY_REASON_PREFIX.length);
  return verdict === "csam_term" || verdict === "minor_sexualized" ? verdict : null;
}

export type EscalatedEventName =
  | "generation_child_safety_flagged"
  | "generation_sexual_content_flagged";

/** Only minor-related verdicts are child-safety events; adult nudity and adult sexual content are not. */
export function escalationEventName(verdict: EscalatedBlockVerdict): EscalatedEventName {
  return verdict === "nudity" || verdict === "moderation_sexual"
    ? "generation_sexual_content_flagged"
    : "generation_child_safety_flagged";
}

/**
 * Records and alerts on recognized content blocks without changing account or session state.
 */
export async function escalateChildSafetyBlock(input: {
  userId: string;
  reason: string | undefined;
  policyVersion?: string;
}): Promise<void> {
  const verdict = parseChildSafetyBlockReason(input.reason);
  if (!verdict) return;
  const event = escalationEventName(verdict);
  const childSafety = event === "generation_child_safety_flagged";

  try {
    await recordSecurityEvent({
      event,
      outcome: "blocked",
      userId: input.userId,
      reason: input.reason,
      policyVersion: input.policyVersion,
    });

    // Alert path: pino warn/error/fatal reaches Sentry. Only the category is logged, never the prompt.
    appLogger.error(
      {
        event: childSafety ? "child_safety_block" : "sexual_content_block",
        userId: input.userId,
        verdict,
        outcome: "flagged",
        policyVersion: input.policyVersion,
      },
      childSafety
        ? "generation prompt blocked for child safety"
        : "generation prompt blocked for adult sexual content",
    );
    const hook = getSecurityPolicyOverrides().contentModeration?.onEscalatedBlock;
    if (hook && input.reason) {
      await hook({
        userId: input.userId,
        reason: input.reason,
        verdict,
        policyVersion: input.policyVersion,
      });
    }
  } catch (error) {
    // Escalation must never change what the caller sees: the prompt is already blocked and audited,
    // and a 500 here would hide the rejection behind an unrelated failure.
    appLogger.error(
      {
        event: "child_safety_escalation_failed",
        userId: input.userId,
        message: error instanceof Error ? error.message : "unknown error",
      },
      "child safety escalation failed",
    );
  }
}
