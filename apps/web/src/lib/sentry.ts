import { env } from "@/env";
import { APP_VERSION } from "@/lib/app-version";
import * as Sentry from "@sentry/react";

const DEFAULT_TRACES_SAMPLE_RATE = 0;

function parseSampleRate(value: string | undefined): number {
  if (!value) return DEFAULT_TRACES_SAMPLE_RATE;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TRACES_SAMPLE_RATE;
  return Math.min(Math.max(parsed, 0), 1);
}

export function isSentryEnabled(): boolean {
  return Boolean(env.VITE_SENTRY_DSN);
}

export function initSentry(): void {
  if (!env.VITE_SENTRY_DSN) return;

  Sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    environment: env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    release: env.VITE_SENTRY_RELEASE || APP_VERSION,
    tracesSampleRate: parseSampleRate(env.VITE_SENTRY_TRACES_SAMPLE_RATE),
    tracePropagationTargets: [/^\//, env.VITE_API_URL],
    sendDefaultPii: false,
  });
}

export function captureException(
  error: unknown,
  context?: Parameters<typeof Sentry.captureException>[1],
): void {
  if (!isSentryEnabled()) return;
  Sentry.captureException(error, context);
}
