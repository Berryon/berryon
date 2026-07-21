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

const redactedQueryValue = "[REDACTED]";

function normalizeQueryKey(key: string): string {
  try {
    return normalizeKey(decodeURIComponent(key.replace(/\+/g, " ")));
  } catch {
    return normalizeKey(key);
  }
}

function sanitizeSensitiveQueryValues(value: string): string {
  return value.replace(
    /([?&])([^=&#\s"'<>`]+)=([^\s"'<>`&?#]*)/g,
    (match, separator: string, key: string, queryValue: string) => {
      if (!sensitiveQueryKeys.has(normalizeQueryKey(key))) return match;
      const followingUrl = /https?:\/\//i.exec(queryValue);
      const safeSuffix =
        followingUrl && followingUrl.index > 0 ? ` ${queryValue.slice(followingUrl.index)}` : "";
      return `${separator}${key}=${redactedQueryValue}${safeSuffix}`;
    },
  );
}

function sanitizeString(value: string): string {
  const dataUrl = /\bdata:[^,\s"'<>`]*,/i.exec(value);
  const sanitizedValue = dataUrl ? `${value.slice(0, dataUrl.index)}[REDACTED_DATA_URL]` : value;
  return sanitizeSensitiveQueryValues(sanitizedValue);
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
