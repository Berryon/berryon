import { loadEnv } from "vite";

interface SentryUploadEnv {
  SENTRY_AUTH_TOKEN?: string;
  SENTRY_ORG?: string;
  SENTRY_PROJECT?: string;
}

export function loadSentryBuildEnv(mode: string, envDir: string) {
  return { ...loadEnv(mode, envDir, ""), ...process.env };
}

export function shouldUploadSentrySourcemaps(command: string, env: SentryUploadEnv): boolean {
  return Boolean(
    command === "build" && env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT,
  );
}

export function resolveSentryRelease(appVersion: string): string {
  return appVersion;
}

export function handleSentrySourcemapUploadError(error: Error): never {
  console.error("[Sentry] Source map upload failed:", error.message);
  throw error;
}
