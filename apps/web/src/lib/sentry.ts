import { env } from "@/env";
import { APP_VERSION } from "@/lib/app-version";
import { isReviewUrl, sanitizeReviewUrl } from "@/lib/review-url-privacy";

const DEFAULT_TRACES_SAMPLE_RATE = 0;
type SentryModule = typeof import("@sentry/react");
type CaptureExceptionContext = Parameters<SentryModule["captureException"]>[1];

let sentryModulePromise: Promise<SentryModule> | null = null;
let sentryUserId: string | null = null;
const BREADCRUMB_URL_FIELDS = ["from", "to", "url", "referrer"] as const;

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

function isCurrentReviewPage(): boolean {
  return typeof window !== "undefined" && isReviewUrl(window.location.href);
}

function shouldDropEvent(event: { request?: { url?: string }; transaction?: string }): boolean {
  return (
    isCurrentReviewPage() ||
    (typeof event.request?.url === "string" && isReviewUrl(event.request.url)) ||
    (typeof event.transaction === "string" && isReviewUrl(event.transaction))
  );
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
    beforeSend: (event) => (shouldDropEvent(event) ? null : event),
    beforeSendTransaction: (event) => (shouldDropEvent(event) ? null : event),
    beforeBreadcrumb: (breadcrumb) => {
      if (!breadcrumb.data) return breadcrumb;

      let changed = false;
      const data = { ...breadcrumb.data };
      for (const field of BREADCRUMB_URL_FIELDS) {
        if (typeof data[field] !== "string") continue;
        const sanitized = sanitizeReviewUrl(data[field]);
        if (sanitized === data[field]) continue;
        data[field] = sanitized;
        changed = true;
      }
      return changed ? { ...breadcrumb, data } : breadcrumb;
    },
  });
  Sentry.setUser(sentryUserId === null ? null : { id: sentryUserId });
}

export async function setSentryUser(userId: string | null): Promise<void> {
  if (!isSentryEnabled()) return;
  sentryUserId = userId;
  // Avoid eagerly importing @sentry/react just to clear an anonymous session before initSentry() runs.
  if (userId === null && sentryModulePromise === null) return;
  const Sentry = await loadSentry();
  // Read the latest identity after loading so a logout cannot restore an old user.
  Sentry.setUser(sentryUserId === null ? null : { id: sentryUserId });
}

export function captureException(error: unknown, context?: CaptureExceptionContext): void {
  if (!isSentryEnabled() || isCurrentReviewPage()) return;
  void loadSentry().then((Sentry) => {
    Sentry.captureException(error, context);
  });
}
