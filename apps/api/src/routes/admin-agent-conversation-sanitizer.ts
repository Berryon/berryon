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

function sanitizeHttpUrl(value: string): string {
  try {
    const url = new URL(value);
    let redacted = false;
    for (const key of [...url.searchParams.keys()]) {
      if (sensitiveQueryKeys.has(normalizeKey(key))) {
        url.searchParams.set(key, "[REDACTED]");
        redacted = true;
      }
    }
    return redacted ? url.toString() : value;
  } catch {
    return value.replace(
      /([?&])([^=&#\s]+)=([^&#\s]*)/g,
      (match, separator: string, key: string) =>
        sensitiveQueryKeys.has(normalizeKey(key)) ? `${separator}${key}=[REDACTED]` : match,
    );
  }
}

const trailingUrlPunctuation = new Set(".,;:!?。，；：！？");
const trailingUrlDelimiters = [
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
] as const;

function countCharacter(value: string, character: string): number {
  return [...value].filter((candidate) => candidate === character).length;
}

function splitTrailingUrlBoundary(value: string): [url: string, boundary: string] {
  let urlEnd = value.length;
  while (urlEnd > 0 && trailingUrlPunctuation.has(value[urlEnd - 1])) urlEnd -= 1;

  for (const [opening, closing] of trailingUrlDelimiters) {
    while (
      value[urlEnd - 1] === closing &&
      countCharacter(value.slice(0, urlEnd), closing) >
        countCharacter(value.slice(0, urlEnd), opening)
    ) {
      urlEnd -= 1;
    }
  }
  return [value.slice(0, urlEnd), value.slice(urlEnd)];
}

function sanitizeHttpUrlSequence(value: string): string {
  const [sequence, boundary] = splitTrailingUrlBoundary(value);
  const sanitizedSequence = sequence
    .split(/([,;](?=https?:\/\/))/i)
    .map((part) => (part === "," || part === ";" ? part : sanitizeHttpUrl(part)))
    .join("");
  return `${sanitizedSequence}${boundary}`;
}

function sanitizeString(value: string): string {
  if (/^data:/i.test(value.trim())) return "[REDACTED_DATA_URL]";
  const sanitizedValue = value.replace(/\bdata:[^\s"'<>`]+/gi, (candidate) => {
    const [, boundary] = splitTrailingUrlBoundary(candidate);
    return `[REDACTED_DATA_URL]${boundary}`;
  });
  return sanitizedValue.replace(/\bhttps?:\/\/[^\s"'<>`]+/gi, (candidate) => {
    return sanitizeHttpUrlSequence(candidate);
  });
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
