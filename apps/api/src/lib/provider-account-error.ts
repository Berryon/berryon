const BALANCE_PATTERN =
  /insufficient[ _](balance|quota|credit)|exhausted balance|exceeded your current quota/i;

export function getProviderAccountError(error: unknown): "key" | "balance" | null {
  if (!error || typeof error !== "object") return null;
  const { status, statusCode, code, message } = error as Record<string, unknown>;
  const statuses = [status, statusCode, code];
  if (statuses.includes(402)) return "balance";
  if (typeof message === "string" && BALANCE_PATTERN.test(message)) return "balance";
  return statuses.includes(401) ? "key" : null;
}
