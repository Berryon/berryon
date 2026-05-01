export interface AppVersionManifest {
  version: string;
  commit?: string;
  builtAt?: string;
}

export const APP_VERSION_CHECK_INTERVAL_MS = 60_000;

export const APP_VERSION =
  typeof __APP_VERSION__ === "string" && __APP_VERSION__.trim() ? __APP_VERSION__ : "dev";

export function hasNewAppVersion(
  currentVersion: string,
  manifest: Pick<AppVersionManifest, "version">,
): boolean {
  const current = currentVersion.trim();
  const remote = manifest.version.trim();

  return Boolean(current && remote && current !== remote);
}

export function shouldCheckAppVersion(
  now: number,
  lastCheckedAt: number | null,
  minIntervalMs = APP_VERSION_CHECK_INTERVAL_MS,
): boolean {
  return lastCheckedAt === null || now - lastCheckedAt >= minIntervalMs;
}

export function buildAppVersionUrl(now = Date.now()): string {
  return `/version.json?t=${now}`;
}
