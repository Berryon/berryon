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
  const queryPair = /[?&]([^=&#\s"'<>`]+)=/g;
  let sanitized = "";
  let cursor = 0;

  while (cursor < value.length) {
    queryPair.lastIndex = cursor;
    const pair = queryPair.exec(value);
    if (!pair) break;

    const valueStart = queryPair.lastIndex;
    sanitized += value.slice(cursor, valueStart);
    cursor = valueStart;
    if (!sensitiveQueryKeys.has(normalizeQueryKey(pair[1]))) continue;

    sanitized += redactedQueryValue;
    const boundaryOffset = value.slice(valueStart).search(/[&#]/);
    const valueEnd = boundaryOffset === -1 ? value.length : valueStart + boundaryOffset;
    const queryValue = value.slice(valueStart, valueEnd);
    const followingUrl = /https?:\/\//i.exec(queryValue);
    if (followingUrl && followingUrl.index > 0) {
      sanitized += " ";
      cursor = valueStart + followingUrl.index;
    } else {
      cursor = valueEnd;
    }
  }

  return sanitized + value.slice(cursor);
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
