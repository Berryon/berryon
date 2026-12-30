import { ERROR_CODES } from "@repo/shared";
import { getDesktopAiNeed } from "@/lib/api-keys";

/**
 * What a failed Agent action can honestly offer next.
 *
 * A failed tool call has no generation task to retry: balance and input failures roll
 * the submission transaction back, so the only recovery paths are adding balance or
 * replaying the turn that produced the call.
 */
export type AgentActionFailureCta =
  | { kind: "retry" }
  | { kind: "recharge" }
  | { kind: "add-key" }
  | { kind: "none" };

export function getAgentActionFailureCta(errorCode: string | undefined): AgentActionFailureCta {
  if (getDesktopAiNeed(errorCode)) return { kind: "add-key" };
  switch (errorCode) {
    case ERROR_CODES.LLM_KEY_REQUIRED:
    case ERROR_CODES.MEDIA_KEY_REQUIRED:
    case ERROR_CODES.LLM_KEY_REJECTED:
    case ERROR_CODES.MEDIA_KEY_REJECTED:
    case ERROR_CODES.LLM_BALANCE_EMPTY:
    case ERROR_CODES.MEDIA_BALANCE_EMPTY:
      return { kind: "add-key" };
    case ERROR_CODES.INSUFFICIENT_BALANCE:
    case ERROR_CODES.PAYMENT_REQUIRED:
    // Legacy code from runs recorded before the USD switch.
    case "INSUFFICIENT_CREDITS":
      return { kind: "recharge" };
    // Plans no longer exist, so these legacy failures have no upgrade path.
    case ERROR_CODES.LIMIT_REACHED:
    case ERROR_CODES.SUBSCRIPTION_REQUIRED:
      return { kind: "none" };
    // These failures need a changed prompt or a new image selection.
    case ERROR_CODES.GENERATION_CONTENT_BLOCKED:
    case "MODEL_RETIRED":
    case "MODEL_REFERENCE_NOT_FOUND":
    case "MODEL_REFERENCE_LIMIT_EXCEEDED":
      return { kind: "none" };
    default:
      return { kind: "retry" };
  }
}
