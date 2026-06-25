import { env } from "@/env";
import { APP_VERSION } from "@/lib/app-version";

const DEFAULT_TRACES_SAMPLE_RATE = 0;
type SentryModule = typeof import("@sentry/react");
type CaptureExceptionContext = Parameters<SentryModule["captureException"]>[1];

let sentryModulePromise: Promise<SentryModule> | null = null;

function loadSentry() {
  sentryModulePromise ??= import("@sentry/react");
  return sentryModulePromise;
}

function parseSampleRate(value: string | undefined): number {
  if (!value) return DEFAULT_TRACES_SAMPLE_RATE;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_TRACES_SAMPLE_RATE;
  return Math.min(Math.max(parsed, 0), 1);
}

export function isSentryEnabled(): boolean {
  return Boolean(env.VITE_SENTRY_DSN);
}

export async function initSentry(): Promise<void> {
  if (!env.VITE_SENTRY_DSN) return;

  const Sentry = await loadSentry();
  Sentry.init({
    dsn: env.VITE_SENTRY_DSN,
    environment: env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    release: APP_VERSION,
    tracesSampleRate: parseSampleRate(env.VITE_SENTRY_TRACES_SAMPLE_RATE),
    tracePropagationTargets: [/^\//, env.VITE_API_URL],
    sendDefaultPii: false,
  });
}

export function captureException(
  error: unknown,
  context?: CaptureExceptionContext,
): void {
  if (!isSentryEnabled()) return;
  void loadSentry().then((Sentry) => {
    Sentry.captureException(error, context);
  });
}
