import * as Sentry from "@sentry/hono/node";

const DEFAULT_TRACES_SAMPLE_RATE = 0;

type SentryReleaseEnv = Record<string, string | undefined>;

export function resolveSentryRelease(env: SentryReleaseEnv = process.env): string | undefined {
  for (const candidate of [
    env.SENTRY_RELEASE,
    env.ZEABUR_GIT_COMMIT_SHA,
    env.RAILWAY_GIT_COMMIT_SHA,
    env.GITHUB_SHA,
  ]) {
    const trimmed = candidate?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function parseSampleRate(value: string | undefined): number {
  if (!value) return DEFAULT_TRACES_SAMPLE_RATE;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TRACES_SAMPLE_RATE;
  return Math.min(Math.max(parsed, 0), 1);
}

export function isSentryConfigured(): boolean {
  return Boolean(process.env.SENTRY_DSN);
}

export function initSentry(): void {
  if (!process.env.SENTRY_DSN) return;

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    enableLogs: true,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    integrations: [
      Sentry.pinoIntegration({
        log: { levels: ["warn", "error", "fatal"] },
      }),
    ],
    release: resolveSentryRelease(),
    tracesSampleRate: parseSampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE),
    sendDefaultPii: false,
  });
}

export { Sentry };
