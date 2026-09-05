export type MarketingToolAnalyticsContext = {
  aspectRatio?: string | null;
  category?: string | null;
  creditsEstimate?: number | null;
  errorCode?: string | null;
  errorStatus?: number | null;
  isSignedIn?: boolean | null;
  locale?: string | null;
  modelId?: string | null;
  promptEdited?: boolean | null;
  promptSlug?: string | null;
  resultCount?: number | null;
  source?: string | null;
  taskStatus?: string | null;
  toolSlug: string;
};

const MAX_PARAM_LENGTH = 100;

export function buildMarketingToolAnalyticsParams(context: MarketingToolAnalyticsContext) {
  return compactAnalyticsParams({
    aspect_ratio: context.aspectRatio,
    estimated_credits: context.creditsEstimate,
    error_code: context.errorCode,
    error_status: context.errorStatus,
    is_signed_in: context.isSignedIn,
    locale: context.locale,
    model_id: context.modelId,
    page_path: getCurrentPagePath(),
    prompt_category: context.category,
    prompt_edited: context.promptEdited,
    prompt_slug: context.promptSlug,
    result_count: context.resultCount,
    source: context.source,
    task_status: context.taskStatus,
    tool_slug: context.toolSlug,
  });
}

export function trackMarketingToolEvent(eventName: string, context: MarketingToolAnalyticsContext) {
  if (typeof window === "undefined") return;

  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== "function") return;

  gtag("event", eventName, buildMarketingToolAnalyticsParams(context));
}

function compactAnalyticsParams(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .map(([key, value]) => [key, normalizeAnalyticsValue(value)]),
  );
}

function normalizeAnalyticsValue(value: unknown) {
  if (typeof value !== "string") return value;
  return value.slice(0, MAX_PARAM_LENGTH);
}

function getCurrentPagePath() {
  if (typeof window === "undefined") return undefined;
  return window.location.pathname;
}
