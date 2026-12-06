const POLICY_ERROR_CODES = new Set([
  "content_policy_violation",
  "image_content_policy_violation",
  "content_filter",
  "safety_rejected",
  "moderation_blocked",
]);

const TECHNICAL_FAILURE_PATTERN =
  /(?:unavailable|timeout|timed\s*out|connection|network|bad\s*gateway|service\s*error|internal\s*error|服务不可用|连接检查|连接失败|连接超时|超时)/i;

const ZH_CONTENT_POLICY_REFUSAL_PATTERN = /^[你您]的请求未通过内容安全审核(?=$|[，。,.：:（(\s])/;

const EN_CONTENT_POLICY_PHRASES = [
  "content policy violation",
  "violates our content policy",
  "violate our content policy",
  "rejected by our safety system",
  "rejected as a result of our safety system",
  "failed content safety review",
  "did not pass content moderation",
  "blocked by content moderation",
] as const;

function normalizeNonEmptyLower(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function isPolicyMessageString(message: unknown): boolean {
  if (typeof message !== "string") {
    return false;
  }
  const trimmed = message.trim();
  if (trimmed.length === 0 || TECHNICAL_FAILURE_PATTERN.test(trimmed)) {
    return false;
  }
  if (ZH_CONTENT_POLICY_REFUSAL_PATTERN.test(trimmed)) {
    return true;
  }
  const lower = trimmed.toLowerCase();
  return EN_CONTENT_POLICY_PHRASES.some((phrase) => lower.includes(phrase));
}

/**
 * Server/adapter-only ACL classifier for APIMart content policy refusals.
 * Accepts either a raw provider message string or a structured error object.
 */
export function isApimartContentPolicyError(error: unknown): boolean {
  if (typeof error === "string") {
    return isPolicyMessageString(error);
  }
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { code?: unknown; type?: unknown; message?: unknown };
  const normalizedCode = normalizeNonEmptyLower(record.code);
  const normalizedType = normalizeNonEmptyLower(record.type);
  if (
    (normalizedCode !== null && POLICY_ERROR_CODES.has(normalizedCode)) ||
    (normalizedType !== null && POLICY_ERROR_CODES.has(normalizedType))
  ) {
    return true;
  }

  return isPolicyMessageString(record.message);
}

/**
 * Server/adapter-only ACL helper preserved for string-only callers.
 * Do not import into end-user Web UI code; resolve UI copy from domain errorCode instead.
 */
export function isApimartContentPolicyMessage(message: unknown): boolean {
  return isApimartContentPolicyError(message);
}
