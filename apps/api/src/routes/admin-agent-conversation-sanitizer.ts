const sensitiveKeys = new Set([
  "authorization",
  "proxyauthorization",
  "xapikey",
  "cookie",
  "setcookie",
  "apikey",
  "apisecret",
  "authtoken",
  "token",
  "accesstoken",
  "refreshtoken",
  "sessiontoken",
  "idtoken",
  "password",
  "secret",
  "clientsecret",
  "credential",
  "privatekey",
  "secretkey",
]);
const sensitiveQueryKeys = new Set([
  ...sensitiveKeys,
  "signature",
  "sig",
  "securitytoken",
  "xamzsignature",
  "xamzcredential",
  "xamzsecuritytoken",
  "xgoogsignature",
  "xgoogcredential",
  "xgoogsecuritytoken",
]);

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function sanitizeString(value: string): string {
  if (/^data:/i.test(value.trim())) return "[REDACTED_DATA_URL]";
  const sanitizedValue = value.replace(/\bdata:[^\s"'<>]+/gi, "[REDACTED_DATA_URL]");
  if (!/^https?:\/\//i.test(sanitizedValue)) return sanitizedValue;
  try {
    const url = new URL(sanitizedValue);
    let redacted = sanitizedValue !== value;
    for (const key of [...url.searchParams.keys()]) {
      if (sensitiveQueryKeys.has(normalizeKey(key))) {
        url.searchParams.set(key, "[REDACTED]");
        redacted = true;
      }
    }
    return redacted ? url.toString() : value;
  } catch {
    return sanitizedValue;
  }
}

export function sanitizeAgentConversationValue(value: unknown): unknown {
  if (typeof value === "string") return sanitizeString(value);
  if (Array.isArray(value)) return value.map(sanitizeAgentConversationValue);
  const record = toRecord(value);
  if (!record) return value;
  return Object.fromEntries(
    Object.entries(record).map(([key, nestedValue]) => [
      key,
      sensitiveKeys.has(normalizeKey(key))
        ? "[REDACTED]"
        : sanitizeAgentConversationValue(nestedValue),
    ]),
  );
}
