import { ERROR_CODES } from "@repo/shared";

/**
 * What a failed Agent action can honestly offer next.
 *
 * A failed tool call has no generation task to retry: credit and input failures roll
 * the submission transaction back, so the only recovery paths are paying for credits,
 * upgrading the plan, or replaying the turn that produced the call.
 */
export type AgentActionFailureCta =
  | { kind: "retry" }
  | { kind: "recharge" }
  | { kind: "upgrade" }
  | { kind: "none" };

export function getAgentActionFailureCta(errorCode: string | undefined): AgentActionFailureCta {
  switch (errorCode) {
    case ERROR_CODES.INSUFFICIENT_CREDITS:
    case ERROR_CODES.PAYMENT_REQUIRED:
      return { kind: "recharge" };
    case ERROR_CODES.LIMIT_REACHED:
    case ERROR_CODES.SUBSCRIPTION_REQUIRED:
      return { kind: "upgrade" };
    // These failures need a changed prompt or a new image selection.
    case ERROR_CODES.GENERATION_CONTENT_BLOCKED:
    case "MODEL_REFERENCE_NOT_FOUND":
    case "MODEL_REFERENCE_LIMIT_EXCEEDED":
      return { kind: "none" };
    default:
      return { kind: "retry" };
  }
}
