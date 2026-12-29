import type { DesktopAiSource } from "./types";

export interface CloudSession {
  apiOrigin: string;
  token: string;
  accountId: string;
  aiSource: DesktopAiSource | null;
  appVersion: string;
}

export function parseCloudSession(value: unknown): CloudSession | null {
  if (!value || typeof value !== "object") return null;
  const { apiOrigin, token, accountId, aiSource, appVersion } = value as Record<string, unknown>;
  if (
    typeof apiOrigin !== "string" ||
    !URL.canParse(apiOrigin) ||
    new URL(apiOrigin).origin !== apiOrigin ||
    typeof token !== "string" ||
    !token ||
    typeof accountId !== "string" ||
    !accountId ||
    typeof appVersion !== "string" ||
    !appVersion ||
    (aiSource !== null && aiSource !== "cloud" && aiSource !== "byok")
  )
    return null;
  return { apiOrigin, token, accountId, aiSource, appVersion };
}
