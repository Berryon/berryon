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

const trailingPunctuation = new Set(".,;:!?。，；：！？");
const openingDelimiterByClosing = {
  ")": "(",
  "]": "[",
  "}": "{",
} as const;
const queryValueContentPattern = /[\p{L}\p{N}%]/u;
const redactedQueryValue = "[REDACTED]";

function countCharacter(value: string, character: string): number {
  return [...value].filter((candidate) => candidate === character).length;
}

function splitTrailingBoundary(value: string): [content: string, boundary: string] {
  let contentEnd = value.length;
  while (contentEnd > 0) {
    const lastCharacter = value[contentEnd - 1];
    if (trailingPunctuation.has(lastCharacter)) {
      contentEnd -= 1;
      continue;
    }
    const openingDelimiter =
      openingDelimiterByClosing[lastCharacter as keyof typeof openingDelimiterByClosing];
    if (
      openingDelimiter &&
      countCharacter(value.slice(0, contentEnd), lastCharacter) >
        countCharacter(value.slice(0, contentEnd), openingDelimiter)
    ) {
      contentEnd -= 1;
      continue;
    }
    break;
  }
  return [value.slice(0, contentEnd), value.slice(contentEnd)];
}

function normalizeQueryKey(key: string): string {
  try {
    return normalizeKey(decodeURIComponent(key.replace(/\+/g, " ")));
  } catch {
    return normalizeKey(key);
  }
}

function splitQueryValueBoundary(value: string): [content: string, boundary: string] {
  const followingUrl = /https?:\/\//i.exec(value);
  if (followingUrl && followingUrl.index > 0) {
    let boundaryStart = followingUrl.index;
    while (boundaryStart > 0 && !queryValueContentPattern.test(value[boundaryStart - 1])) {
      boundaryStart -= 1;
    }
    if (boundaryStart < followingUrl.index) {
      return [value.slice(0, boundaryStart), value.slice(boundaryStart)];
    }
  }
  return splitTrailingBoundary(value);
}

function isAlreadyRedactedQueryValue(value: string): boolean {
  if (!value.startsWith(redactedQueryValue)) return false;
  const suffix = value.slice(redactedQueryValue.length);
  if (!suffix) return true;
  const followingUrl = /https?:\/\//i.exec(suffix);
  if (!followingUrl || followingUrl.index === 0) return false;
  return [...suffix.slice(0, followingUrl.index)].every(
    (character) => !queryValueContentPattern.test(character),
  );
}

function sanitizeSensitiveQueryValues(value: string): string {
  return value.replace(
    /([?&])([^=&#\s"'<>`]+)=([^\s"'<>`&?#]*)/g,
    (match, separator: string, key: string, queryValue: string) => {
      if (!sensitiveQueryKeys.has(normalizeQueryKey(key))) return match;
      if (isAlreadyRedactedQueryValue(queryValue)) return match;
      const [, boundary] = splitQueryValueBoundary(queryValue);
      return `${separator}${key}=${redactedQueryValue}${boundary}`;
    },
  );
}

function sanitizeString(value: string): string {
  const sanitizedValue = value.replace(/\bdata:[^\s"'<>`]+/gi, (candidate) => {
    const [, boundary] = splitTrailingBoundary(candidate);
    return `[REDACTED_DATA_URL]${boundary}`;
  });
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
