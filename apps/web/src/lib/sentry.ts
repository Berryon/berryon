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

type SentryExceptionValue = {
  type?: string;
  value?: string;
  mechanism?: { handled?: boolean };
};

type SentryEventLike = {
  request?: { url?: string };
  transaction?: string;
  tags?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  exception?: { values?: SentryExceptionValue[] };
};

function isCurrentReviewPage(): boolean {
  return typeof window !== "undefined" && isReviewUrl(window.location.href);
}

function shouldDropEvent(event: SentryEventLike): boolean {
  return (
    isCurrentReviewPage() ||
    (typeof event.request?.url === "string" && isReviewUrl(event.request.url)) ||
    (typeof event.transaction === "string" && isReviewUrl(event.transaction))
  );
}

function isAbortException(exception: SentryExceptionValue): boolean {
  return (
    exception.type === "AbortError" ||
    (typeof exception.value === "string" && exception.value.startsWith("AbortError"))
  );
}

function isBenignAbortError(event: SentryEventLike): boolean {
  const hasTags =
    event.tags !== undefined && Object.values(event.tags).some((value) => value !== undefined);
  if (hasTags) return false;
  if (event.contexts?.react !== undefined || event.contexts?.tldraw !== undefined) {
    return false;
  }
  const exceptions = event.exception?.values;
  if (!exceptions?.length) return false;
  if (exceptions.some((exception) => exception.mechanism?.handled === true)) {
    return false;
  }
  return exceptions.every(isAbortException);
}

function shouldDropErrorEvent(event: SentryEventLike): boolean {
  return shouldDropEvent(event) || isBenignAbortError(event);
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
    denyUrls: [/^https?:\/\/accounts\.google\.com\/gsi\//i],
    sendDefaultPii: false,
    beforeSend: (event) => (shouldDropErrorEvent(event) ? null : event),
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
