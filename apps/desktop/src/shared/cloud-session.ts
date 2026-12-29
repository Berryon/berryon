import type { DesktopAiSource } from "./types";

export interface CloudSession {
  apiOrigin: string;
  token: string | null;
  accountId: string | null;
  aiSource: DesktopAiSource | null;
  appVersion: string;
}

function isOptionalText(value: unknown): value is string | null {
  return value === null || (typeof value === "string" && value !== "");
}

export function parseCloudSession(value: unknown): CloudSession | null {
  if (!value || typeof value !== "object") return null;
  const { apiOrigin, token, accountId, aiSource, appVersion } = value as Record<string, unknown>;
  if (
    typeof apiOrigin !== "string" ||
    !URL.canParse(apiOrigin) ||
    new URL(apiOrigin).origin !== apiOrigin ||
    !isOptionalText(token) ||
    !isOptionalText(accountId) ||
    (token === null) !== (accountId === null) ||
    typeof appVersion !== "string" ||
    !appVersion ||
    (aiSource !== null && aiSource !== "cloud" && aiSource !== "byok")
  )
    return null;
  return { apiOrigin, token, accountId, aiSource, appVersion };
}
